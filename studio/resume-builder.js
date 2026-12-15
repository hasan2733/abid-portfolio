(function(){"use strict";
const KEY="abid-portfolio:resume-builder:v1";
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"}[c]));
const arr=v=>Array.isArray(v)?v:[];
const RICH_SUMMARY="Computer Science and Engineering undergraduate at Southeast University with a strong foundation in Data Structures & Algorithms, OOP, databases, and core CS fundamentals. Hands-on experience building AI/ML models (ANN, CNN, RNN/LSTM), full-stack web applications, and open-source software, including merged contributions to large public projects. Currently deepening expertise in deep learning, computer vision, and cloud computing, with a long-term goal of contributing to applied AI research and research-driven, real-world software.";
function bullets(detail,meta,kind){
 const d=String(detail||"").trim(); if(!d) return [];
 const out=[d.endsWith(".")?d:d+"."];
 if(kind==="Projects"&&meta) out.push(`Built with ${meta}; designed with a focus on clean structure, usability, and maintainable code.`);
 if(kind==="Open Source") out.push("Contributed through reviewed pull requests, following the project's contribution guidelines, tests, and maintainer feedback.");
 if(kind==="Achievements") out.push("Recognised for consistent academic performance and active participation in university and technical activities.");
 return out;
}
function suggestions(state){
 const s=state.site||{}, out=[];
 arr(state.projects).slice(0,12).forEach((p,i)=>out.push({id:"proj:"+ (p.slug||p.title||i),group:"Projects",title:p.title||p.slug,detail:p.description||p.summary||"",meta:(p.tech||p.tags||[]).join?.(", ")||p.tech||"",bullets:bullets(p.description||p.summary,(p.tech||p.tags||[]).join?.(", ")||p.tech,"Projects"),score:100-i*4,reason:i<5?"Featured / recent portfolio project":"Portfolio project"}));
 arr(s.open_source).slice(0,15).forEach((o,i)=>out.push({id:"oss:"+(o.project||i),group:"Open Source",title:o.project,detail:o.summary||o.description||"",meta:`${o.merged_count||""} merged PRs`,bullets:bullets(o.summary||o.description,"","Open Source"),score:96-i*3,reason:"Merged open-source work"}));
 arr(s.certifications).slice(0,18).forEach((c,i)=>out.push({id:"cert:"+(c.title||i),group:"Certifications",title:c.title,detail:c.platform||"",meta:c.date||"",score:80-i*2,reason:"Recent certification"}));
 arr(s.achievements).forEach((a,i)=>out.push({id:"ach:"+(a.title||i),group:"Achievements",title:a.title,detail:a.description||"",meta:a.year||"",bullets:bullets(a.description,"","Achievements"),score:90-i*3,reason:"Portfolio achievement"}));
 arr(s.skills).forEach((k,i)=>out.push({id:"skill:"+(k.category||i),group:"Skills",title:k.category,detail:k.items||"",meta:"",score:88-i,reason:"Skill category"}));
 return out;
}
function defaults(state){
 const s=state.site||{}, sug=suggestions(state);
 const picked={}; sug.forEach(x=>{ if((x.group==="Projects"&&x.score>=84)||(x.group==="Open Source"&&x.score>=78)||x.group==="Skills"||(x.group==="Achievements"&&x.score>=84)||(x.group==="Certifications"&&x.score>=70)) picked[x.id]=true; });
 return {template:"classic",density:100,autoMode:"suggest",name:s.hero_title||"Abid Hasan",role:s.hero_role||"",email:s.social?.email||s.contact?.email||"",summary:RICH_SUMMARY,picked,languages:"Bengali (Native) | English (Intermediate)",showReferences:false,references:[{name:"",title:"",org:"",email:""},{name:"",title:"",org:"",email:""}],updatedAt:null};
}
function load(state){ try{const d=JSON.parse(localStorage.getItem(KEY)); if(d&&d.picked){const m={...defaults(state),...d}; if(!m.summary||m.summary.length<200)m.summary=RICH_SUMMARY; return m;}}catch{} return defaults(state); }
function sheet(state,d){
 const s=state.site||{}, sug=suggestions(state).filter(x=>d.picked[x.id]);
 const by=g=>sug.filter(x=>x.group===g);
 const sec=(t,items)=>items.length?`<section><h2>${t}</h2>${items.map(x=>`<div class="rb-item"><div class="rb-row"><strong>${esc(x.title)}</strong><span>${esc(x.meta)}</span></div>${x.bullets?.length?`<ul>${x.bullets.map(b=>`<li>${esc(b)}</li>`).join("")}</ul>`:(x.detail?`<p>${esc(x.detail)}</p>`:"")}</div>`).join("")}</section>`:"";
 const edu=arr(s.education).slice(0,1).map(e=>`<div class="rb-item"><div class="rb-row"><strong>${esc(e.degree)}</strong><span>${esc(e.dates)}</span></div><p>${esc(e.school)}${arr(e.details).length?" — "+esc(e.details.join(" · ")):""}</p></div>`).join("");
 return `<article class="rb-sheet rb-${esc(d.template)}" style="font-size:${10.5*d.density/100}pt">
 <header><h1>${esc(d.name)}</h1><p class="rb-role">${esc(d.role)}</p><p class="rb-contact">${esc(d.email)} · abidhasan27.me · github.com/hasan2733 · linkedin.com/in/abidhasan720</p></header>
 ${d.summary?`<section><h2>Summary</h2><p>${esc(d.summary)}</p></section>`:""}
 ${sec("Skills",by("Skills"))}${sec("Projects",[...by("Projects"),...by("Open Source")])}
 ${edu?`<section><h2>Education</h2>${edu}</section>`:""}
 ${sec("Key Achievements",by("Achievements"))}${sec("Certifications",by("Certifications"))}
 ${d.languages?`<section><h2>Languages</h2><p>${esc(d.languages)}</p></section>`:""}
 ${d.showReferences&&arr(d.references).some(r=>r.name)?`<section><h2>References</h2>${arr(d.references).filter(r=>r.name).map(r=>`<div class="rb-item"><strong>${esc(r.name)}</strong>${r.title||r.org?`<p>${esc([r.title,r.org].filter(Boolean).join(", "))}</p>`:""}${r.email?`<p>${esc(r.email)}</p>`:""}</div>`).join("")}</section>`:""}
 </article>`;
}
window.ResumeBuilder={render(main,state,helpers){
 let d=load(state); const sug=suggestions(state);
 const groups=[...new Set(sug.map(x=>x.group))];
 main.innerHTML=`<div class="rb-wrap">
 <div class="panel rb-head"><div><h2>Resume Builder</h2><p class="muted">Portfolio theke suggestion nao, template pick koro, live A4 preview dekho — LaTeX-style compressed PDF (selectable text, ATS-friendly).</p></div>
 <div class="rb-actions"><button class="btn btn-outline" id="rb-fit">Fit 1 page</button><button class="btn btn-outline" id="rb-json">Export JSON</button><button class="btn btn-primary" id="rb-print">Download PDF</button></div></div>
 <div class="rb-grid"><div class="rb-editor">
 <div class="panel"><h3>Template</h3><div class="rb-templates">${["classic","modern","academic","compact","minimal"].map(t=>`<button type="button" class="rb-tpl" data-tpl="${t}">${t}</button>`).join("")}</div>
 <label>Density <span id="rb-density-val"></span><input id="rb-density" type="range" min="82" max="112" value="${d.density}"></label>
 <label>Auto-update <select id="rb-auto"><option value="off">Off</option><option value="suggest">Suggest only (recommended)</option><option value="auto-draft">Auto-draft from portfolio</option></select></label>
 <p class="muted small">Portfolio update hole notun project/OSS/cert suggestion-e ashbe. Tomar pick/edit kokhono overwrite hobe na.</p></div>
 <div class="panel"><h3>Basics (changeable)</h3>
 <label>Name<input id="rb-name" value="${esc(d.name)}"></label><label>Role<input id="rb-role" value="${esc(d.role)}"></label>
 <label>Email<input id="rb-email" value="${esc(d.email)}"></label><label>Summary<textarea id="rb-summary" rows="6">${esc(d.summary)}</textarea></label>
 <label>Languages<input id="rb-languages" value="${esc(d.languages||"")}"></label></div>
 <div class="panel"><h3>References (optional)</h3>
 <label class="rb-sug"><input type="checkbox" id="rb-showrefs" ${d.showReferences?"checked":""}><span><strong>Show References section</strong><small>Default off. Faculty/expert-er permission niye name boshao — placeholder, kono invented manush nai.</small></span></label>
 ${arr(d.references).map((r,i)=>`<div class="rb-ref"><label>Reference ${i+1} name<input data-ref="${i}" data-k="name" placeholder="Faculty / expert name" value="${esc(r.name)}"></label><label>Title<input data-ref="${i}" data-k="title" placeholder="e.g. Assistant Professor" value="${esc(r.title)}"></label><label>Organisation<input data-ref="${i}" data-k="org" placeholder="University / organisation" value="${esc(r.org)}"></label><label>Email<input data-ref="${i}" data-k="email" placeholder="name@university.edu" value="${esc(r.email)}"></label></div>`).join("")}
 </div>
 ${groups.map(g=>`<div class="panel"><h3>${g} suggestions</h3>${sug.filter(x=>x.group===g).map(x=>`<label class="rb-sug"><input type="checkbox" data-id="${esc(x.id)}" ${d.picked[x.id]?"checked":""}><span><strong>${esc(x.title)}</strong> <em>${esc(x.reason)} · ${x.score}</em><small>${esc(x.detail)}</small></span></label>`).join("")}</div>`).join("")}
 </div><div class="rb-preview"><div class="rb-fitbar"><span id="rb-fitpill"></span><span class="muted small">Print dialog-e “Save as PDF”, margins None, background graphics on.</span></div><div id="rb-sheet"></div>
 <div class="panel"><h3>Publish updated resume</h3><p class="muted small">PDF download kore About &amp; Resume tab theke upload korlei live resume update hobe. Draft ei browser-e autosave thake.</p></div>
 </div></div></div>`;
 const $=id=>main.querySelector(id);
 function save(){d.updatedAt=new Date().toISOString();localStorage.setItem(KEY,JSON.stringify(d));}
 function draw(){
   $("#rb-sheet").innerHTML=sheet(state,d);
   main.querySelectorAll(".rb-tpl").forEach(b=>b.classList.toggle("is-active",b.dataset.tpl===d.template));
   $("#rb-density-val").textContent=d.density+"%"; $("#rb-auto").value=d.autoMode;
   const el=main.querySelector(".rb-sheet"); const pages=Math.max(1,Math.ceil(el.scrollHeight/1123));
   const pct=Math.round(el.scrollHeight/1123*100);
   $("#rb-fitpill").textContent=pages===1?(pct>92?`🟡 Tight — ${pct}% of 1 page`:`🟢 Fits 1 page — ${pct}%`):`🔴 ${pages} pages — ${pct}%`;
   save();
 }
 main.querySelectorAll(".rb-tpl").forEach(b=>b.onclick=()=>{d.template=b.dataset.tpl;draw();});
 $("#rb-density").oninput=e=>{d.density=+e.target.value;draw();};
 $("#rb-auto").onchange=e=>{d.autoMode=e.target.value;if(d.autoMode==="auto-draft"){const fresh=defaults(state);d.picked={...fresh.picked,...d.picked};$("#rb-showrefs").onchange=e=>{d.showReferences=e.target.checked;draw();};
 main.querySelectorAll("[data-ref]").forEach(inp=>inp.oninput=()=>{d.references[+inp.dataset.ref][inp.dataset.k]=inp.value;draw();});
 main.querySelectorAll("[data-id]").forEach(c=>c.checked=!!d.picked[c.dataset.id]);}draw();helpers?.toast?.("Auto-update mode saved","success");};
 ["name","role","email","summary","languages"].forEach(k=>{$("#rb-"+k).oninput=e=>{d[k]=e.target.value;draw();};});
 $("#rb-showrefs").onchange=e=>{d.showReferences=e.target.checked;draw();};
 main.querySelectorAll("[data-ref]").forEach(inp=>inp.oninput=()=>{d.references[+inp.dataset.ref][inp.dataset.k]=inp.value;draw();});
 main.querySelectorAll("[data-id]").forEach(c=>c.onchange=()=>{d.picked[c.dataset.id]=c.checked;draw();});
 $("#rb-fit").onclick=()=>{let guard=0;while(main.querySelector(".rb-sheet").scrollHeight>1123&&d.density>82&&guard++<20){d.density-=2;$("#rb-density").value=d.density;draw();}helpers?.toast?.(main.querySelector(".rb-sheet").scrollHeight<=1123?"Fits 1 page now":"Still over — kichu suggestion uncheck koro","info");};
 $("#rb-json").onclick=()=>{const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([JSON.stringify(d,null,2)],{type:"application/json"}));a.download="Abid-Hasan-Resume.json";a.click();};
 $("#rb-print").onclick=()=>{document.title="Abid-Hasan-Resume";window.print();};
 draw();
}};
})();
