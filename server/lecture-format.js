// Identify supported lecture formats from the first 1024 bytes. This is not malware scanning.
export function matchesLecture(name,bytes){
  const ext=name.split('.').pop().toLowerCase()
  const starts=(...prefix)=>prefix.every((n,i)=>bytes[i]===n)
  const text=new TextDecoder().decode(bytes)
  if(!bytes.length||starts(77,90)||starts(127,69,76,70)||/^\s*<(?:!doctype\s+html|html|script|svg)\b/i.test(text))return false
  switch(ext){
    case 'pdf':return text.includes('%PDF-')
    case 'jpg':case 'jpeg':return starts(255,216,255)
    case 'png':return starts(137,80,78,71,13,10,26,10)
    case 'webp':return text.startsWith('RIFF')&&String.fromCharCode(...bytes.slice(8,12))==='WEBP'
    case 'gif':return /^GIF8[79]a/.test(text)
    case 'bmp':return starts(66,77)
    case 'tif':case 'tiff':return starts(73,73,42,0)||starts(77,77,0,42)
    case 'heic':case 'heif':case 'avif':return String.fromCharCode(...bytes.slice(4,8))==='ftyp'
    case 'txt':case 'md':case 'csv':return !bytes.includes(0)||starts(255,254)||starts(254,255)
    case 'xls':case 'ppt':case 'doc':return starts(208,207,17,224,161,177,26,225)
    case 'docx':case 'dotx':case 'pptx':case 'xlsx':case 'odt':case 'odp':case 'ods':return starts(80,75,3,4)
    default:return false
  }
}
export async function verifyLarge(bucket,key,size){
  if(!bucket||!Number.isInteger(size)||size<=45*1024*1024||size>512*1024*1024)return false
  const obj=await bucket.get(key,{range:{offset:0,length:1024}})
  if(!obj)return false
  const bytes=new Uint8Array(await obj.arrayBuffer())
  return obj.size===size&&matchesLecture(key,bytes)
}
