/** Writes big-endian binary data, as OpenType tables are laid out. */
export class BinaryWriter {
	private bytes = new Uint8Array(1024);
	private view = new DataView(this.bytes.buffer);
	length = 0;

	/** Makes room for `size` bytes and returns their offset. It may replace bytes and view. */
	private reserve(size: number): number {
		const offset = this.length;
		if (offset + size > this.bytes.length) {
			const bigger = new Uint8Array(Math.max(this.bytes.length * 2, offset + size));
			bigger.set(this.bytes);
			this.bytes = bigger;
			this.view = new DataView(bigger.buffer);
		}
		this.length += size;
		return offset;
	}

	u8(value: number): this {
		const offset = this.reserve(1);
		this.view.setUint8(offset, value);
		return this;
	}
	i8(value: number): this {
		const offset = this.reserve(1);
		this.view.setInt8(offset, value);
		return this;
	}
	u16(value: number): this {
		const offset = this.reserve(2);
		this.view.setUint16(offset, value);
		return this;
	}
	i16(value: number): this {
		const offset = this.reserve(2);
		this.view.setInt16(offset, value);
		return this;
	}
	u32(value: number): this {
		const offset = this.reserve(4);
		this.view.setUint32(offset, value);
		return this;
	}
	i32(value: number): this {
		const offset = this.reserve(4);
		this.view.setInt32(offset, value);
		return this;
	}
	/** A 16.16 fixed-point number. */
	fixed(value: number): this {
		return this.i32(Math.round(value * 0x10000));
	}
	/** A 2.14 fixed-point number, as normalized axis coordinates are stored. */
	f2dot14(value: number): this {
		return this.i16(Math.round(value * 0x4000));
	}
	tag(tag: string): this {
		if (tag.length !== 4) throw new Error(`Bad table tag: ${tag}`);
		for (let i = 0; i < 4; i++) this.u8(tag.charCodeAt(i));
		return this;
	}
	/** A LONGDATETIME: seconds since 1904-01-01. */
	dateTime(date: Date): this {
		const seconds = Math.floor(date.getTime() / 1000) + 2082844800;
		this.u32(Math.floor(seconds / 0x100000000));
		return this.u32(seconds % 0x100000000);
	}
	write(data: Uint8Array): this {
		const offset = this.reserve(data.length);
		this.bytes.set(data, offset);
		return this;
	}
	/** Pads with zeros up to a multiple of `alignment` bytes. */
	align(alignment: number): this {
		while (this.length % alignment !== 0) this.u8(0);
		return this;
	}
	/** Overwrites a 16-bit value written earlier, such as an offset known only later. */
	setU16(offset: number, value: number): this {
		this.view.setUint16(offset, value);
		return this;
	}
	setU32(offset: number, value: number): this {
		this.view.setUint32(offset, value);
		return this;
	}
	toUint8Array(): Uint8Array<ArrayBuffer> {
		return this.bytes.slice(0, this.length);
	}
}

/** The OpenType table checksum: the sum of the data as 32-bit big-endian words. */
export function tableChecksum(data: Uint8Array): number {
	const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
	let sum = 0;
	for (let i = 0; i < data.length; i += 4) {
		let word = 0;
		for (let j = 0; j < 4; j++)
			word = word * 256 + (i + j < data.length ? view.getUint8(i + j) : 0);
		sum = (sum + word) % 0x100000000;
	}
	return sum;
}
