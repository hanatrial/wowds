/* Tab "Insight SFA": sumber = tab "Display" di Google Sheet (dibaca langsung saat tab dibuka).
   Toggle per jenis display (Rak Nutrisari / 15 Tier / 3 Hanger), filter PIC = dropdown PIC di atas. */
const SFA_URL='https://docs.google.com/spreadsheets/d/1uSwNeozmwTrfQuR40-D-L4zYXj-OAI8-Uy7tasIqmkY/export?format=csv&gid=1199092910';
const SFA_JENIS=['Rak Nutrisari','15 Tier','3 Hanger'];
let SFA_DATA=null,SFA_SEL='Rak Nutrisari',SFA_LOADING=false,SFA_LIST=[];

function sfaCsv(t){
  const o=[];let r=[],s='',q=false;
  for(let i=0;i<t.length;i++){const c=t[i];
    if(q){if(c==='"'){if(t[i+1]==='"'){s+='"';i++;}else q=false;}else s+=c;}
    else if(c==='"')q=true;else if(c===','){r.push(s);s='';}else if(c==='\n'){r.push(s);o.push(r);r=[];s='';}else if(c!=='\r')s+=c;}
  if(s||r.length){r.push(s);o.push(r);}
  return o;
}
// baris disamakan dengan bentuk WOW_SALES: [toko, pic, branch, jenis, '', PA HILO[], PA NS[], Sales[]] supaya wsAgg/wsGrowthAvg bisa dipakai
function sfaParse(csv){
  const R=sfaCsv(csv),h=R[0].map(x=>x.trim());
  const cols=[];h.forEach((x,i)=>{const m=x.match(/^(\w+) (\d{4}) - PA HILO$/i);if(m)cols.push({i,m:m[2]+'-'+String(new Date(m[1]+' 1, 2000').getMonth()+1).padStart(2,'0')});});
  if(!cols.length||h[3]!=='KETERANGAN'||h[4]!=='PIC')throw new Error('format tab Display berubah');
  const num=x=>+String(x||'').replace(/,/g,'')||0;
  const seen=new Set(),rows=[];
  R.slice(1).forEach(r=>{
    const toko=(r[2]||'').replace(/\s+/g,' ').trim(),jenis=(r[3]||'').trim(),pic=(r[4]||'').trim();
    if(!toko||!pic)return;
    const k=jenis+'|'+pic+'|'+toko.toUpperCase();if(seen.has(k))return;seen.add(k); // baris kembar (beda nama SPV saja) dihitung sekali
    rows.push([toko,pic,(r[0]||'').trim(),jenis,'',cols.map(c=>num(r[c.i])),cols.map(c=>num(r[c.i+1])),cols.map(c=>num(r[c.i+2]))]);
  });
  let n=cols.length;while(n&&!rows.some(r=>r[7][n-1]))n--;   // buang bulan yang belum ada datanya
  return {m:cols.slice(0,n).map(c=>c.m),r:rows};
}
function sfaSet(j){SFA_SEL=j;renderWowSfa();}
function renderWowSfa(){
  const box=document.getElementById('wow-sfa');if(!box)return;
  if(!SFA_DATA){
    box.innerHTML='<div class="ins-empty">Memuat data tab Display…</div>';
    if(SFA_LOADING)return;SFA_LOADING=true;
    fetch(SFA_URL).then(x=>{if(!x.ok)throw new Error('HTTP '+x.status);return x.text();})
      .then(t=>{SFA_DATA=sfaParse(t);SFA_LOADING=false;renderWowSfa();})
      .catch(e=>{SFA_LOADING=false;box.innerHTML='<div class="ins-empty">Gagal memuat tab Display: '+wsEsc(e.message)+'. Buka ulang tab untuk mencoba lagi.</div>';});
    return;
  }
  const M=SFA_DATA.m,n=M.length,Y1=M[n-1].slice(0,4),Y0=String(+Y1-1);
  const i1=[],i0=[];M.forEach((m,i)=>{if(m.startsWith(Y1))i1.push(i);if(m.startsWith(Y0))i0.push(i);});
  const l3=[n-3,n-2,n-1],lbl=m=>wsMl(m);
  const pic=(document.getElementById('f-mds')||{}).value||'',cari=((document.getElementById('f-store')||{}).value||'').trim().toLowerCase();
  const rows=SFA_DATA.r.filter(r=>r[3]===SFA_SEL&&(!pic||r[1]===pic)&&(!cari||r[0].toLowerCase().includes(cari)));
  const tombol='<div class="ins-mode">'+SFA_JENIS.map(j=>'<button class="'+(j===SFA_SEL?'on':'')+'" onclick="sfaSet(\''+j+'\')">'+j+' ('+SFA_DATA.r.filter(r=>r[3]===j&&(!pic||r[1]===pic)).length+')</button>').join('')+'<span class="ins-note" style="margin:0 0 0 8px">Sumber: tab Display. Filter periode, bulan, dan kabupaten tidak berlaku.</span></div>';
  if(!rows.length){box.innerHTML=tombol+'<div class="ins-empty">Tidak ada toko pada filter ini.</div>';return;}
  const stat=rs=>{const e=wsAgg(rs,n),g=wsGrowthAvg(e,i1,i0,rs.length);const le=a=>l3.reduce((s,i)=>s+a[i],0)/3/rs.length;return {toko:rs.length,om:g.c.om,g:g.g.om,ns:le(e.ns),hi:le(e.hilo),aktif:e.ea[n-1],e};};
  const A=stat(rows);
  const kpi=(t,v,s)=>'<div class="ins-kpi"><span>'+t+'</span><b>'+v+'</b><small>'+s+'</small></div>';
  const kpis='<div class="ins-kpis ws-k4">'
    +kpi('Toko '+SFA_SEL,A.toko,A.aktif+' bertransaksi di '+lbl(M[n-1]))
    +kpi('Omzet rata-rata / bulan '+Y1,wsRp(A.om),i1.length+' bulan sampai '+lbl(M[n-1]))
    +kpi('Growth rata-rata',wsPct(A.g),'vs rata-rata '+Y0)
    +kpi('Line/EA 3 bulan',wsNum(A.ns+A.hi,2),'NS '+wsNum(A.ns,2)+' · HILO '+wsNum(A.hi,2))
    +'</div>';
  const thn=y=>WS_BLN.map((b,k)=>{const i=M.indexOf(y+'-'+String(k+1).padStart(2,'0'));return i>=0?A.e.sv[i]:null;});
  const tren='<div class="ins-card ins-wide"><h4>Tren omzet toko '+SFA_SEL+' · '+Y0+' vs '+Y1+'</h4>'+wsSvgLine({labels:WS_BLN,fmt:v=>wsRp(v,true),series:[{name:'Omzet '+Y0,color:'#8EB69B',vals:thn(Y0)},{name:'Omzet '+Y1,color:'#0B2B26',vals:thn(Y1)}]})+'</div>';
  const merah=g=>g!=null&&g<0?'<span class="ins-w">'+wsPct(g)+'</span>':wsPct(g);
  let tabel;
  if(!pic){
    const by={};rows.forEach(r=>(by[r[1]]=by[r[1]]||[]).push(r));
    const l=Object.entries(by).map(([p,rs])=>({p,...stat(rs)})).sort((a,b)=>b.om-a.om);
    tabel='<div class="ins-card ins-wide"><h4>Per PIC · '+SFA_SEL+'</h4><p class="ins-note">Pilih PIC di filter atas untuk melihat daftar tokonya.</p>'
      +wowInsTable(['PIC','Toko','Omzet/bulan','Growth','Line/EA NS','Line/EA HILO','Bertransaksi '+lbl(M[n-1])],l.map(x=>[wsEsc(x.p),x.toko,wsRp(x.om,true),merah(x.g),wsNum(x.ns,2),wsNum(x.hi,2),x.aktif+' / '+x.toko]))+'</div>';
  }else{
    const l=rows.map(r=>{const s=stat([r]);let t='';for(let i=n-1;i>=0;i--)if(r[7][i]>0){t=lbl(M[i]);break;}return {r,...s,t};}).sort((a,b)=>b.om-a.om);
    SFA_LIST=l.map(x=>[x.r[1],x.r[0],x.r[2],x.r[3],Math.round(x.om),x.g==null?'':Math.round(x.g*10)/10,Math.round(x.ns*100)/100,Math.round(x.hi*100)/100,x.t||'belum pernah']);
    tabel='<div class="ins-card ins-wide"><h4>Toko '+SFA_SEL+' · PIC '+wsEsc(pic)+'</h4>'
      +wowInsTable(['Toko','Branch','Omzet/bulan','Growth','Line/EA NS','Line/EA HILO','Terakhir transaksi'],l.map(x=>[wsEsc(x.r[0]),wsEsc(x.r[2]),wsRp(x.om,true),merah(x.g),wsNum(x.ns,2),wsNum(x.hi,2),x.t||'belum pernah']))
      +'<button class="ins-exp" onclick="sfaExport()">⬇ Export Excel · '+l.length+' toko</button></div>';
  }
  box.innerHTML=tombol+kpis+'<div class="ins-grid">'+tren+tabel+'</div>';
}
function sfaExport(){
  ensureXlsx().then(()=>{
    const ws=XLSX.utils.aoa_to_sheet([['PIC','Toko','Branch','Jenis display','Omzet/bulan','Growth %','Line/EA NS','Line/EA HILO','Terakhir transaksi']].concat(SFA_LIST));
    ws['!cols']=[12,52,14,16,14,10,12,12,18].map(wch=>({wch}));
    const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,ws,'SFA');
    XLSX.writeFile(wb,'sfa_'+SFA_SEL.replace(/ /g,'_')+'_'+new Date().toISOString().slice(0,10)+'.xlsx');
  }).catch(()=>alert('Gagal memuat pustaka Excel. Cek koneksi lalu coba lagi.'));
}
