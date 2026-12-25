import { PDFExtract } from "../lib/index.mjs";

function buildPdf({ key = "a.txt", name = "a.txt", annotation = "" }) {
	const objects = [
		`<</Type/Catalog/Pages 2 0 R/Names <</EmbeddedFiles <</Names [(${key}) 3 0 R]>>>>>>`,
		"<</Type/Pages/Kids[5 0 R]/Count 1>>",
		`<</Type/Filespec/F(${name})/UF(${name})/EF <</F 4 0 R>>>>`,
		"<</Length 5>>\nstream\nowned\nendstream",
		`<</Type/Page/Parent 2 0 R/MediaBox[0 0 100 100]/Annots[${annotation}]>>`
	];
	let pdf = "%PDF-1.7\n";
	const offsets = [];
	for (const [index, object] of objects.entries()) {
		offsets.push(pdf.length);
		pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
	}
	const xref = pdf.length;
	const entries = offsets.map(offset => `${String(offset).padStart(10, "0")} 00000 n \n`).join("");
	pdf += `xref\n0 6\n0000000000 65535 f \n${entries}trailer <</Size 6/Root 1 0 R>>\nstartxref\n${xref}\n%%EOF\n`;
	return Buffer.from(pdf, "latin1");
}

async function attachmentFilename(key) {
	const data = await new PDFExtract().extractBuffer(buildPdf({ key }), { includeAttachments: true });
	expect(data.attachments).toHaveLength(1);
	expect(Buffer.from(data.attachments[0].base64data, "base64").toString()).toBe("owned");
	return data.attachments[0].filename;
}

async function extractAnnotation(name, annotation) {
	const data = await new PDFExtract().extractBuffer(buildPdf({ name, annotation }), {});
	expect(data.pages[0].annotations).toHaveLength(1);
	return data.pages[0].annotations[0];
}

const annotationFilenames = [
	["a.txt", "a.txt"],
	["../../MARKER.txt", "MARKER.txt"],
	[String.raw`..\\..\\WIN.txt`, "WIN.txt"],
	["C:DRIVE.txt", "DRIVE.txt"],
	[String.raw`nul\000byte.txt`, "nulbyte.txt"],
	["..", "attachment.bin"],
	[".", "attachment.bin"],
	["C:..", "attachment.bin"]
];

describe("attachment filenames", () => {
	it.each([
		["a.txt", "a.txt"],
		["../../MARKER.txt", "MARKER.txt"],
		[String.raw`..\\..\\WIN.txt`, "WIN.txt"],
		["/etc/ABS.txt", "ABS.txt"],
		[String.raw`C:\\dir\\DRIVE.txt`, "DRIVE.txt"],
		["C:DRIVE.txt", "DRIVE.txt"],
		[String.raw`nul\000byte.txt`, "nulbyte.txt"],
		["..", "attachment.bin"],
		[".", "attachment.bin"],
		[String.raw`.\000.`, "attachment.bin"],
		["C:..", "attachment.bin"],
		["dir/", "attachment.bin"],
		["", "attachment.bin"]
	])("should strip path components from key %j", async (key, expected) => {
		expect(await attachmentFilename(key)).toBe(expected);
	});
});

describe("annotation filenames", () => {
	it.each(annotationFilenames)("should strip path components from file attachment name %j", async (name, expected) => {
		const { file } = await extractAnnotation(name, "<</Type/Annot/Subtype/FileAttachment/Rect[0 0 10 10]/FS 3 0 R>>");
		expect(file.filename).toBe(expected);
		expect(Buffer.from(file.base64data, "base64").toString()).toBe("owned");
	});

	it.each(annotationFilenames)("should strip path components from link attachment name %j", async (name, expected) => {
		const { attachment } = await extractAnnotation(name, "<</Type/Annot/Subtype/Link/Rect[0 0 10 10]/A <</S/GoToE/T <</R/C/N(a.txt)>>>>>>");
		expect(attachment.filename).toBe(expected);
		expect(attachment.rawFilename).toBe(expected);
		expect(Buffer.from(attachment.content).toString()).toBe("owned");
	});
});
