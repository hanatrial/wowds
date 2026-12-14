/* Tab "Insight SFA": sumber = tab "Display" di Google Sheet (dibaca langsung saat tab dibuka).
   Toggle per jenis display (Rak Nutrisari / 15 Tier / 3 Hanger), filter PIC, klik nama toko untuk detail. */
const SFA_URL='https://docs.google.com/spreadsheets/d/1uSwNeozmwTrfQuR40-D-L4zYXj-OAI8-Uy7tasIqmkY/export?format=csv&gid=1199092910';
const SFA_JENIS=['Rak Nutrisari','15 Tier','3 Hanger'];
let SFA_DATA=null,SFA_SEL='Rak Nutrisari',SFA_LOADING=false,SFA_LISTS={},SFA_DETAIL=null;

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
function sfaSet(j){SFA_SEL=j;SFA_DETAIL=null;renderWowSfa();}
function sfaPic(p){const f=document.getElementById('f-mds');if(f){f.value=p;wowFilterPic();}}
function sfaToko(i){SFA_DETAIL=i;renderWowSfa();if(i!=null)document.getElementById('sfa-detail')?.scrollIntoView({behavior:'smooth',block:'start'});}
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
  const l3=[n-3,n-2,n-1],lbl=m=>wsMl(m),akhir=lbl(M[n-1]);
  const pic=(document.getElementById('f-mds')||{}).value||'',cari=((document.getElementById('f-store')||{}).value||'').trim().toLowerCase();
  const rows=SFA_DATA.r.filter(r=>r[3]===SFA_SEL&&(!pic||r[1]===pic)&&(!cari||r[0].toLowerCase().includes(cari)));
  const pics=[...new Set(SFA_DATA.r.map(r=>r[1]))].sort();
  const tombol='<div class="ins-mode">'+SFA_JENIS.map(j=>'<button class="'+(j===SFA_SEL?'on':'')+'" onclick="sfaSet(\''+j+'\')">'+j+' ('+SFA_DATA.r.filter(r=>r[3]===j&&(!pic||r[1]===pic)).length+')</button>').join('')
    +'<select class="fi" onchange="sfaPic(this.value)"><option value="">Semua PIC</option>'+pics.map(p=>'<option'+(p===pic?' selected':'')+'>'+wsEsc(p)+'</option>').join('')+'</select>'
    +'<span class="ins-note" style="margin:0 0 0 8px">Sumber: tab Display · data sampai '+akhir+'. Filter periode, bulan, dan kabupaten tidak berlaku. Klik nama toko untuk detail.</span></div>';
  if(!rows.length){box.innerHTML=tombol+'<div class="ins-empty">Tidak ada toko pada filter ini.</div>';return;}

  // ── hitungan dasar ──
  const stat=rs=>{const e=wsAgg(rs,n),g=wsGrowthAvg(e,i1,i0,rs.length);const le=a=>l3.reduce((s,i)=>s+a[i],0)/3/(rs.length||1);return {toko:rs.length,om:g.c.om,g:g.g.om,gr:g,ns:le(e.ns),hi:le(e.hilo),aktif:e.ea[n-1],e};};
  const perToko=rows.map(r=>{const s=stat([r]);let t=-1;for(let i=n-1;i>=0;i--)if(r[7][i]>0){t=i;break;}return {r,i:SFA_DATA.r.indexOf(r),...s,om0:s.gr.p.om||0,last:t};});
  const A=stat(rows);
  const grp=pic?2:1,grpNama=pic?'Branch':'PIC';
  const by={};rows.forEach(r=>(by[r[grp]]=by[r[grp]]||[]).push(r));
  const G=Object.entries(by).map(([k,rs])=>({k,...stat(rs)})).sort((a,b)=>b.om-a.om);
  const merah=g=>g!=null&&g<0?'<span class="ins-w">'+wsPct(g)+'</span>':wsPct(g);
  const nama=x=>'<a href="#" onclick="sfaToko('+x.i+');return false" style="color:inherit">'+wsEsc(x.r[0])+'</a>';
  const card=(t,body,wide)=>'<div class="ins-card'+(wide?' ins-wide':'')+'"><h4>'+t+'</h4>'+body+'</div>';
  const note=t=>'<p class="ins-note">'+t+'</p>';
  const exp=(k,label)=>'<button class="ins-exp" onclick="sfaExport(\''+k+'\')">⬇ Export Excel · '+label+' ('+SFA_LISTS[k].length+')</button>';
  const baris=x=>[x.r[1],x.r[0],x.r[2],x.r[3],Math.round(x.om0),Math.round(x.om),x.g==null?'':Math.round(x.g*10)/10,Math.round(x.ns*100)/100,Math.round(x.hi*100)/100,x.last<0?'belum pernah':lbl(M[x.last])];

  const turun=perToko.filter(x=>x.g!=null&&x.om<x.om0).sort((a,b)=>(a.om-a.om0)-(b.om-b.om0));
  const tidur=perToko.filter(x=>x.last>=0&&x.last<n-3).sort((a,b)=>b.om0-a.om0);
  const belum=perToko.filter(x=>x.last<0);
  const top=perToko.slice().sort((a,b)=>b.om-a.om);
  SFA_LISTS={semua:top.map(baris),turun:turun.map(baris),tidur:tidur.map(baris),belum:belum.map(baris)};

  // ── ringkasan ──
  const kpi=(t,v,s)=>'<div class="ins-kpi"><span>'+t+'</span><b>'+v+'</b><small>'+s+'</small></div>';
  const kpis='<div class="ins-kpis ws-k4">'
    +kpi('Toko '+SFA_SEL,A.toko,A.aktif+' bertransaksi di '+akhir+' ('+Math.round(A.aktif/A.toko*100)+'%)')
    +kpi('Omzet rata-rata / bulan '+Y1,wsRp(A.om),Y0+': '+wsRp(A.gr.p.om)+' · '+i1.length+' bulan')
    +kpi('Growth rata-rata',wsPct(A.g),'NS '+wsPct(A.gr.g.ns)+' · HILO '+wsPct(A.gr.g.hi))
    +kpi('Line/EA 3 bulan',wsNum(A.ns+A.hi,2),'NS '+wsNum(A.ns,2)+' · HILO '+wsNum(A.hi,2))
    +'</div>';
  const gMin=G.filter(x=>x.g!=null).sort((a,b)=>a.g-b.g);
  const tks=[
    '<b>Omzet</b> rata-rata '+wsRp(A.om)+' per bulan di '+Y1+', '+wsPct(A.g)+' dibanding '+Y0+'.',
    gMin.length>1?'<b>'+grpNama+' terlemah</b> '+wsEsc(gMin[0].k)+' ('+wsPct(gMin[0].g)+'), terkuat '+wsEsc(gMin[gMin.length-1].k)+' ('+wsPct(gMin[gMin.length-1].g)+').':'<b>Line/EA</b> '+wsNum(A.ns+A.hi,2)+' item per toko per bulan.',
    '<b>'+turun.length+' toko</b> omzetnya turun, <b>'+tidur.length+'</b> berhenti beli 3 bulan, <b>'+belum.length+'</b> belum pernah transaksi.'
  ];
  const tk='<div class="ins-tks">'+tks.map((t,i)=>'<div class="ins-tk"><em>0'+(i+1)+'</em><p>'+t+'</p></div>').join('')+'</div>';

  // ── detail satu toko ──
  let detail='';
  const d=SFA_DETAIL!=null?SFA_DATA.r[SFA_DETAIL]:null;
  if(d&&d[3]===SFA_SEL&&(!pic||d[1]===pic)){
    const thn=(a,y)=>WS_BLN.map((b,k)=>{const i=M.indexOf(y+'-'+String(k+1).padStart(2,'0'));return i>=0?a[i]:null;});
    const s=stat([d]),jenis=SFA_DATA.r.filter(r=>r[0]===d[0]&&r[1]===d[1]).map(r=>r[3]);
    detail='<div class="ins-card ins-wide" id="sfa-detail"><h4>Detail toko · '+wsEsc(d[0])+'</h4>'
      +note('PIC '+wsEsc(d[1])+' · '+wsEsc(d[2])+' · display: '+jenis.map(wsEsc).join(', ')+' · omzet/bulan '+wsRp(s.om)+' ('+wsPct(s.g)+') · Line/EA NS '+wsNum(s.ns,2)+', HILO '+wsNum(s.hi,2))
      +wsSvgLine({labels:WS_BLN,fmt:v=>wsRp(v,true),series:[{name:'Omzet '+Y0,color:'#8EB69B',vals:thn(d[7],Y0)},{name:'Omzet '+Y1,color:'#0B2B26',vals:thn(d[7],Y1)}]})
      +wowInsTable(['Bulan '+Y1,'Omzet','Omzet '+Y0,'PA NS','PA HILO'],i1.map(i=>{const j=M.indexOf(Y0+M[i].slice(4));return [lbl(M[i]),wsRp(d[7][i],true),j>=0?wsRp(d[7][j],true):'—',d[6][i],d[5][i]];}))
      +'<button class="ins-exp" onclick="sfaToko(null)">✕ Tutup detail</button></div>';
  }

  // ── grafik ──
  const thn=y=>WS_BLN.map((b,k)=>{const i=M.indexOf(y+'-'+String(k+1).padStart(2,'0'));return i>=0?A.e.sv[i]:null;});
  const tren=card('Tren omzet toko '+SFA_SEL+' · '+Y0+' vs '+Y1,wsSvgLine({labels:WS_BLN,fmt:v=>wsRp(v,true),series:[{name:'Omzet '+Y0,color:'#8EB69B',vals:thn(Y0)},{name:'Omzet '+Y1,color:'#0B2B26',vals:thn(Y1)}]}),true);

  const jn=SFA_JENIS.map(j=>{const rs=SFA_DATA.r.filter(r=>r[3]===j&&(!pic||r[1]===pic));return rs.length?{j,...stat(rs)}:null;}).filter(Boolean);
  const banding=card('Perbandingan jenis display'+(pic?' · '+wsEsc(pic):''),
    note('Omzet per toko per bulan '+Y1+'. Toko yang punya dua jenis display ikut di keduanya.')
    +wowInsTable(['Jenis','Toko','Omzet/toko/bulan','Growth','Line/EA NS','Line/EA HILO','Bertransaksi'],jn.map(x=>[x.j===SFA_SEL?'<b>'+x.j+'</b>':x.j,x.toko,wsRp(x.om/x.toko,true),merah(x.g),wsNum(x.ns,2),wsNum(x.hi,2),Math.round(x.aktif/x.toko*100)+'%'])),true);

  const gCell=(g,c,f)=>'<td class="'+wsYoyCls(g)+'"><b>'+(g==null?'·':(g>0?'+':'')+Math.round(g)+'%')+'</b><small>'+(c==null?'':f(c))+'</small></td>';
  const fOm=v=>wsRp(v,true),fLe=v=>wsNum(v,2);
  const hmG=card('Heatmap growth rata-rata · per '+grpNama,
    note('Rata-rata bulanan '+Y1+' dibanding '+Y0+'. Angka kecil = rata-rata '+Y1+'.')
    +'<div class="ins-hm"><table><thead><tr><th>'+grpNama+'</th><th>Toko</th><th>Omzet</th><th>Line/EA NS</th><th>Line/EA HILO</th></tr></thead><tbody>'
    +G.map(x=>'<tr><th>'+wsEsc(x.k)+'</th><td class="ws-cnt">'+x.toko+'</td>'+gCell(x.gr.g.om,x.gr.c.om,fOm)+gCell(x.gr.g.ns,x.gr.c.ns,fLe)+gCell(x.gr.g.hi,x.gr.c.hi,fLe)+'</tr>').join('')
    +'</tbody></table></div>',true);

  const hmY=card('Heatmap omzet bulanan vs tahun lalu · per '+grpNama,
    note('Omzet tiap bulan '+Y1+' dibanding bulan yang sama '+Y0+'.')
    +'<div class="ins-hm"><table><thead><tr><th>'+grpNama+'</th>'+i1.map(i=>'<th>'+lbl(M[i])+'</th>').join('')+'</tr></thead><tbody>'
    +G.map(x=>'<tr><th>'+wsEsc(x.k)+'</th>'+i1.map(i=>{const j=M.indexOf(Y0+M[i].slice(4)),v=j>=0&&x.e.sv[j]>0?(x.e.sv[i]/x.e.sv[j]-1)*100:null;return '<td class="'+wsYoyCls(v)+'" title="'+wsRp(x.e.sv[i])+'">'+(v==null?'·':(v>0?'+':'')+Math.round(v)+'%')+'</td>';}).join('')+'</tr>').join('')
    +'</tbody></table></div>',true);

  const mx=Math.max(1,...G.map(x=>Math.max(x.ns,x.hi)));
  const le=card('Line/EA per '+grpNama+' · 3 bulan terakhir',
    '<div class="bc"><div class="bc-key"><span class="k1"></span>NS <span class="k2"></span>HILO</div>'
    +G.slice().sort((a,b)=>(a.ns+a.hi)-(b.ns+b.hi)).map(x=>'<div class="bc-row bc-dual"><span class="bc-l">'+wsEsc(x.k)+'</span><span class="bc-d"><span class="bc-t"><i style="width:'+Math.max(2,Math.round(x.ns/mx*80))+'%"></i><b>'+wsNum(x.ns,2)+'</b></span><span class="bc-t"><i class="h" style="width:'+Math.max(2,Math.round(x.hi/mx*80))+'%"></i><b>'+wsNum(x.hi,2)+'</b></span></span></div>').join('')+'</div>');
  const porsi=n2=>top.slice(0,n2).reduce((s,x)=>s+x.om,0)/(A.om||1)*100;
  const n20=Math.ceil(rows.length*0.2);
  const konsen=card('Konsentrasi omzet '+Y1,
    wowInsTable(['Kelompok','Porsi omzet'],[['10 toko teratas',Math.round(porsi(10))+'%'],['20% toko teratas ('+n20+')',Math.round(porsi(n20))+'%'],['50% toko terbawah',Math.round(100-porsi(Math.ceil(rows.length/2)))+'%']]));

  // ── daftar toko ──
  const t10=(judul,ket,list,kunci,label,kolom,isi)=>card(judul,note(ket)+wowInsTable(kolom,list.slice(0,10).map(isi),'Tidak ada.')+exp(kunci,label),true);
  const cTurun=t10('Toko tidak bertumbuh · growth minus','<b>'+turun.length+' toko</b> omzet per bulannya lebih kecil dari '+Y0+'. Diurut dari penurunan terbesar.',turun,'turun','toko turun',
    ['Toko','PIC','Omzet/bln '+Y0,'Omzet/bln '+Y1,'Growth'],x=>[nama(x),wsEsc(x.r[1]),wsRp(x.om0,true),wsRp(x.om,true),merah(x.g)]);
  const cTidur=t10('Toko tanpa transaksi 3 bulan terakhir','Pernah beli, sekarang berhenti. Diurut dari omzet '+Y0+' terbesar.',tidur,'tidur','toko berhenti beli',
    ['Toko','PIC','Branch','Terakhir','Omzet/bln '+Y0],x=>[nama(x),wsEsc(x.r[1]),wsEsc(x.r[2]),lbl(M[x.last]),wsRp(x.om0,true)]);
  const cBelum=t10('Toko belum pernah transaksi','Sudah punya display tetapi omzet nol sejak '+lbl(M[0])+'.',belum,'belum','belum pernah transaksi',
    ['Toko','PIC','Branch'],x=>[nama(x),wsEsc(x.r[1]),wsEsc(x.r[2])]);
  const cSemua=card('Semua toko '+SFA_SEL+(pic?' · '+wsEsc(pic):'')+' ('+top.length+')',
    note('Cari lewat kotak "Toko" di atas. Klik nama untuk detail per bulan.')
    +'<div style="max-height:420px;overflow:auto">'+wowInsTable(['Toko','PIC','Branch','Omzet/bulan','Growth','NS','HILO','Terakhir'],top.map(x=>[nama(x),wsEsc(x.r[1]),wsEsc(x.r[2]),wsRp(x.om,true),merah(x.g),wsNum(x.ns,2),wsNum(x.hi,2),x.last<0?'belum pernah':lbl(M[x.last])]))+'</div>'
    +exp('semua','semua toko'),true);

  // PR = yang minus: toko turun dikumpulkan per PIC (atau branch), diurut dari rupiah yang hilang
  const hilang=l=>l.reduce((q,x)=>q+x.om0-x.om,0);
  const pr=G.map(x=>{const l=turun.filter(t=>t.r[grp]===x.k);return {...x,n:l.length,rp:hilang(l)};}).filter(x=>x.n||x.g<0||x.gr.g.ns<0||x.gr.g.hi<0).sort((a,b)=>b.rp-a.rp);
  const cPR=card('PR · yang minus per '+grpNama,
    note('<b>'+turun.length+' toko turun</b>, omzet yang hilang '+wsRp(hilang(turun),true)+' per bulan dibanding '+Y0+'. Merah = growth di bawah 0%.')
    +wowInsTable([grpNama,'Toko turun','Omzet hilang/bulan','Growth omzet','Growth Line/EA NS','Growth Line/EA HILO'],pr.map(x=>[wsEsc(x.k),x.n+' / '+x.toko,'<span class="ins-w">'+wsRp(x.rp,true)+'</span>',merah(x.g),merah(x.gr.g.ns),merah(x.gr.g.hi)]),'Tidak ada yang minus.'),true);
  box.innerHTML=tombol+kpis+tk+'<div class="ins-grid">'+detail+cPR+cTurun+tren+banding+hmG+hmY+le+konsen+cTidur+cBelum+cSemua+'</div>';
}
function sfaExport(k){
  const l=SFA_LISTS[k]||[];if(!l.length){alert('Tidak ada data untuk diexport.');return;}
  const Y1=SFA_DATA.m[SFA_DATA.m.length-1].slice(0,4);
  ensureXlsx().then(()=>{
    const ws=XLSX.utils.aoa_to_sheet([['PIC','Toko','Branch','Jenis display','Omzet/bulan '+(Y1-1),'Omzet/bulan '+Y1,'Growth %','Line/EA NS','Line/EA HILO','Terakhir transaksi']].concat(l));
    ws['!cols']=[12,52,14,16,18,18,10,12,12,18].map(wch=>({wch}));
    const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,ws,'SFA');
    XLSX.writeFile(wb,'sfa_'+k+'_'+SFA_SEL.replace(/ /g,'_')+'_'+new Date().toISOString().slice(0,10)+'.xlsx');
  }).catch(()=>alert('Gagal memuat pustaka Excel. Cek koneksi lalu coba lagi.'));
}
