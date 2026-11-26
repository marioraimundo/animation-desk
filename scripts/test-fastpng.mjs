import { encode, decode } from "fast-png";
const w = 2, h = 2;
const data = new Uint8Array(w*h*4);
for (let i=0;i<w*h;i++){ data[i*4]=255; data[i*4+1]=255; data[i*4+2]=255; data[i*4+3]=i*64; }
const png = encode({ width: w, height: h, data, channels: 4 });
console.log("png", png.length, png[0], png[1], png[2], png[3]);
const dec = decode(png);
console.log("decoded", dec.width, dec.height, dec.channels, dec.data.length);
