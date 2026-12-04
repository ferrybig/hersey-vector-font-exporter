/**
 * Writes a ZIP archive without compression, which is all the export needs: WOFF2 files are
 * already compressed. https://pkware.cachefly.net/webdocs/casestudies/APPNOTE.TXT
 */
import { BinaryWriter } from './sfnt/BinaryWriter';

export interface ZipEntry {
	name: string;
	data: Uint8Array;
}

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
	let c = n;
	for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
	return c >>> 0;
});

export function crc32(data: Uint8Array): number {
	let crc = 0xffffffff;
	for (const byte of data) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
	return (crc ^ 0xffffffff) >>> 0;
}

/** ZIP stores everything little-endian; BinaryWriter writes big-endian, so swap the bytes. */
class LittleEndian {
	private readonly w: BinaryWriter;
	constructor(w: BinaryWriter) {
		this.w = w;
	}
	u16(value: number): this {
		this.w.u8(value & 0xff).u8((value >>> 8) & 0xff);
		return this;
	}
	u32(value: number): this {
		return this.u16(value & 0xffff).u16(value >>> 16);
	}
}

/** The date as MS-DOS stores it: time and date words in local time. */
function dosDateTime(date: Date): { time: number; date: number } {
	return {
		time:
			(date.getHours() << 11) | (date.getMinutes() << 5) | Math.floor(date.getSeconds() / 2),
		date: ((date.getFullYear() - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate(),
	};
}

export function zip(entries: ZipEntry[], now = new Date()): Uint8Array<ArrayBuffer> {
	const out = new BinaryWriter();
	const le = new LittleEndian(out);
	const central = new BinaryWriter();
	const cle = new LittleEndian(central);
	const { time, date } = dosDateTime(now);
	const UTF8_NAMES = 0x0800;
	for (const entry of entries) {
		const name = new TextEncoder().encode(entry.name);
		const crc = crc32(entry.data);
		const offset = out.length;
		le.u32(0x04034b50) // local file header
			.u16(20) // version needed: 2.0
			.u16(UTF8_NAMES)
			.u16(0) // stored, no compression
			.u16(time)
			.u16(date)
			.u32(crc)
			.u32(entry.data.length)
			.u32(entry.data.length)
			.u16(name.length)
			.u16(0); // extra field length
		out.write(name).write(entry.data);
		cle.u32(0x02014b50) // central directory header
			.u16(20) // version made by
			.u16(20)
			.u16(UTF8_NAMES)
			.u16(0)
			.u16(time)
			.u16(date)
			.u32(crc)
			.u32(entry.data.length)
			.u32(entry.data.length)
			.u16(name.length)
			.u16(0) // extra field length
			.u16(0) // comment length
			.u16(0) // disk number
			.u16(0) // internal attributes
			.u32(0) // external attributes
			.u32(offset);
		central.write(name);
	}
	const centralOffset = out.length;
	out.write(central.toUint8Array());
	le.u32(0x06054b50) // end of central directory
		.u16(0)
		.u16(0)
		.u16(entries.length)
		.u16(entries.length)
		.u32(central.length)
		.u32(centralOffset)
		.u16(0); // comment length
	return out.toUint8Array();
}
