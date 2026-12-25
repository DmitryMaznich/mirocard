import {open,chromium,S,fresh,lines} from "./lib.mjs";
const b=await chromium.launch(); const D=4;
const T={ru:"Светит солнце.",uk:"Світить сонце.",bg:"Слънцето свети.",kk:"Күн жарқырап тұр.",en:"The sun is shining.",sl:"Sonce sije."};
const tool=async(p,k,re)=>{ await p.locator('.p2-tray [data-kind="'+k+'"]').click(); await p.waitForTimeout(300); const o=p.locator('.p2-tray-opts button'); const names=await o.evaluateAll(a=>a.map(x=>x.getAttribute("aria-label"))); const i=names.findIndex(n=>re.test(n)); console.log(k,names.join("; "),"->",i); if(i>=0) await o.nth(i).click(); await p.waitForTimeout(300); await p.locator('.p2-tray-back').click(); await p.waitForTimeout(200); };
const zoom=async(p,z)=>{ for(let i=0;i<40;i++){ const v=parseInt(await p.locator(".p2-bar-pct").textContent()); if(v>=z*100) break; await p.evaluate(()=>{const c=document.querySelector(".propis2-page-col");c.dispatchEvent(new WheelEvent("wheel",{bubbles:true,cancelable:true,ctrlKey:true,deltaY:-12,clientX:20,clientY:200}))}); await p.waitForTimeout(40);} await p.waitForTimeout(200); await p.evaluate(()=>{const c=document.querySelector(".propis2-page-col");c.scrollTop=0;c.scrollLeft=6}); await p.waitForTimeout(400); console.log(await p.locator(".p2-bar-pct").textContent()); };
const lang=async l=>{ const p=await open(b,l,D); await p.getByText("Новая тетрадь").first().click(); await p.waitForTimeout(900);
 if(l=="sl"){ await tool(p,(await p.evaluate(()=>[...document.querySelectorAll(".p2-tray button")].find(b=>/Бумага/.test(b.textContent))?.dataset.kind)), /5 мм/); }
 const f=p.locator('[aria-label="Текст страницы"]'); await f.focus(); await p.keyboard.type(T[l]); await p.waitForTimeout(400);
 if(l=="en") await tool(p,"style",/соединённые$/); if(l=="sl") await tool(p,"style",/Pisane/);
 await f.focus(); for(const s of ["",T[l]]){ await p.keyboard.press("Enter"); if(s) await p.keyboard.type(s);} await p.waitForTimeout(500);
 await zoom(p,l=="en"?1.32:1.38); await p.waitForTimeout(200); await p.screenshot({path:S+"/L"+l+".png"}); await p.context().close(); };
const main=async()=>{ const p=await open(b,"ru",D); const shot=n=>p.screenshot({path:S+"/"+n+".png"});
 await p.getByText("Новая тетрадь").first().click(); await p.waitForTimeout(900); await shot("m0");
 const f=p.locator('[aria-label="Текст страницы"]'); await f.focus();
 const R=["Мм","Маша","мама","Маша любит кота.","","Кота зовут Мурзик.","","Маша и Мурзик играют.",""];
 for(let i=0;i<R.length;i++){ if(i) await p.keyboard.press("Enter"); if(R[i]) await p.keyboard.type(R[i]); await p.waitForTimeout(250); if([0,1,3].includes(i)) { await p.waitForTimeout(500); await shot("m"+(i+1)); if(i<2){ await zoom(p,1.4); await shot("m"+(i+1)+"z"); } } }
 await p.waitForTimeout(400); await p.locator('[aria-label="Показать ученику"]').click(); await p.waitForTimeout(1200); await shot("m5");
 await p.locator('[aria-label="Печать"]').click(); await p.waitForTimeout(800); await shot("m6"); };
const r=await Promise.allSettled([main(),...Object.keys(T).map(lang)]); r.forEach(x=>x.reason&&console.log(x.reason.message.slice(0,400)));
await b.close();
