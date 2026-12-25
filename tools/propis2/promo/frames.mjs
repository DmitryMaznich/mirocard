import {chromium,S} from "./lib.mjs"; import fs from "node:fs";
fs.mkdirSync(S+"/frames",{recursive:true});
const uri=(f,m)=>"data:"+m+";base64,"+fs.readFileSync(f.startsWith("..")?new URL(f,import.meta.url):f).toString("base64");
const fonts=["cyrillic","latin","cyrillic-ext","latin-ext"].flatMap(s=>["800","900"].map(w=>"@font-face{font-family:N;font-weight:"+w+";src:url("+uri("../../../landing/fonts/nunito-"+s+"-"+w+"-normal.woff2","font/woff2")+");unicode-range:"+({latin:"U+0-FF,U+2000-206F","latin-ext":"U+100-24F",cyrillic:"U+400-45F,U+490-491","cyrillic-ext":"U+460-48F,U+492-52F"})[s]+"}")).join("");
// n, image, zoom, origin x/y in css px of the 405x720 screen, caption, caption y (css px, centre), tap point
const F=[
 ["01-hook","m5",1.5,[12,95],"Прописи с <b>именем</b><br>вашего ребёнка",500],
 ["02-blank","m0",1,[0,0],"В готовых тетрадях<br>его <b>нет</b>",490],
 ["03-letter","m1z",1,[0,0],"Буква, которая<br><b>не получается</b>",490],
 ["04-name","m2z",1,[0,0],"Его <b>имя</b>. Точки —<br>где начинать",490],
 ["05-sentence","m4",1,[0,0],"<b>Свои</b> слова<br>и предложения",490],
 ["06-ready","m5",1,[0,0],"Лист готов.<br><b>Печатайте</b>",500],
 ...[["ru","Русский"],["uk","Українська"],["bg","Български"],["kk","Қазақша"],["en","English"],["sl","Slovenščina"]].map(([l,t],i)=>["07-"+(i+1)+"-"+l,"L"+l,1,[0,0],"Пишите на <b>6 языках</b>",515,t]),
];
const css=fonts+"*{box-sizing:border-box}body{margin:0}.f{position:relative;width:405px;height:720px;overflow:hidden;font-family:N}.f img.s{position:absolute;left:0;top:0;width:405px;height:720px;transform-origin:0 0}.c{position:absolute;left:0;right:0;display:flex;flex-direction:column;align-items:center;gap:10px;transform:translateY(-50%)}.c p{margin:0;background:#fff;color:#1f2d2b;font-weight:900;font-size:29px;line-height:1.3;text-align:center;padding:14px 20px 15px;border-radius:18px;box-shadow:0 6px 24px rgba(30,40,40,.28);max-width:372px}.c b{font-weight:900;background:#ffd84d;border-radius:7px;padding:0 6px;margin:0 -2px}.l{background:#1f3833;color:#fff;font-weight:800;font-size:21px;border-radius:99px;padding:7px 20px}.e{background:#1f3833;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:34px;color:#fff}.e img{width:270px}.e h1{margin:0;font-size:38px;line-height:1.2;font-weight:900;text-align:center}.e h1 b{background:#ffd84d;color:#1f2d2b;border-radius:9px;padding:0 9px}.e span{font-size:26px;font-weight:800}";
const b=await chromium.launch(); 
const shot=async(n,h)=>{const p=await b.newPage({viewport:{width:405,height:720},deviceScaleFactor:1080/405}); await p.setContent("<meta charset=utf-8><style>"+css+"</style>"+h); await p.evaluate(()=>document.fonts.ready); await p.waitForTimeout(150); await p.screenshot({path:S+"/frames/"+n+".png"}); await p.close();};
await Promise.all([...F.map(([n,i,z,[x,y],c,cy,t])=>shot(n,"<div class=f><img class=s style='transform:scale("+z+") translate(-"+x+"px,-"+y+"px)' src='"+uri(S+"/"+i+".png","image/png")+"'><div class=c style='top:"+cy+"px'>"+(t?"<div class=l>"+t+"</div>":"")+"<p>"+c+"</p></div></div>")),
 shot("08-end","<div class='f e'><img src='"+uri("../../../landing/mironium-logo-white.svg","image/svg+xml")+"'><h1>Соберите<br><b>свой</b> лист</h1><span>mironium.com</span></div>")]);
await b.close();
