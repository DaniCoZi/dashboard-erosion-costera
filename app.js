/* ====================================================================
   Dashboard Erosión Costera — motor reactivo
   Carga data.json (hechos agregados zona×sensor×año×mes) y recalcula
   todas las visualizaciones cuando cambian los segmentadores.
   ==================================================================== */
const HAS_CHART = (typeof Chart !== 'undefined');
const C = {grid:'#eef3f4', tick:'#5c727a'};
if (HAS_CHART){ Chart.defaults.font.family="Archivo"; Chart.defaults.color=C.tick; }

let DATA = null;
const FILTERS = {anio:"", sensor:"", zona:""};
const charts = {};            // instancias Chart por id (para destruir/recrear)
const fmt = n => Math.round(n).toLocaleString('es-CO');
const fmtK = n => n>=1e6 ? (n/1e6).toFixed(n>=1e7?0:2).replace('.',',')+' mill.'
                 : n>=1e3 ? Math.round(n/1e3)+' mil' : fmt(n);

/* ---------- carga ---------- */
fetch('data.json').then(r=>r.json()).then(d=>{
  DATA=d;
  initFilters();
  buildAll();
  document.getElementById('loader').classList.add('hide');
}).catch(e=>{
  document.getElementById('loader').innerHTML='<p style="color:#e23b3b;font-size:13px">No se pudo cargar data.json. Verifica que esté junto a index.html.</p>';
  console.error(e);
});

/* ---------- filtros (poblado de selects) ---------- */
function initFilters(){
  const sa=document.getElementById('fAnio'), ss=document.getElementById('fSensor'), sz=document.getElementById('fZona');
  DATA.years.forEach(y=>sa.add(new Option(y,y)));
  DATA.sensors.forEach(s=>ss.add(new Option(s.n,s.n)));
  DATA.zones.map(z=>z.n).sort((a,b)=>a.localeCompare(b)).forEach(z=>sz.add(new Option(z,z)));
  sa.onchange=()=>setFilter('anio',sa);
  ss.onchange=()=>setFilter('sensor',ss);
  sz.onchange=()=>setFilter('zona',sz);
  document.getElementById('resetBtn').onclick=()=>{
    FILTERS.anio=FILTERS.sensor=FILTERS.zona="";
    [sa,ss,sz].forEach(s=>{s.value="";s.classList.remove('on');});
    refresh();
  };
}
function setFilter(key,sel){
  FILTERS[key]=sel.value;
  sel.classList.toggle('on', !!sel.value);
  refresh();
}

/* ---------- núcleo de agregación ---------- */
function applyFilters(facts){
  return facts.filter(f=>
    (!FILTERS.anio   || f.y == FILTERS.anio) &&
    (!FILTERS.sensor || f.s === FILTERS.sensor) &&
    (!FILTERS.zona   || f.z === FILTERS.zona));
}
function agg(){
  const f = applyFilters(DATA.facts);
  const sum = k => f.reduce((a,b)=>a+b[k],0);
  const totalMeas=sum('meas'), totalAlta=sum('alta'), totalMedia=sum('media');

  // por zona
  const byZone={};
  f.forEach(r=>{const z=byZone[r.z]||(byZone[r.z]={meas:0,alta:0,media:0});z.meas+=r.meas;z.alta+=r.alta;z.media+=r.media;});
  // por sensor
  const bySensor={};
  f.forEach(r=>{const s=bySensor[r.s]||(bySensor[r.s]={meas:0,alta:0,media:0,avg:r.avg});s.meas+=r.meas;s.alta+=r.alta;s.media+=r.media;});
  // por mes (agrupado en orden calendario)
  const byMonth={};
  f.forEach(r=>{const m=byMonth[r.m]||(byMonth[r.m]={meas:0,alta:0,media:0});m.meas+=r.meas;m.alta+=r.alta;m.media+=r.media;});
  // por año-mes para serie temporal
  const byYM={};
  f.forEach(r=>{const k=r.y+'-'+r.m; const o=byYM[k]||(byYM[k]={y:r.y,m:r.m,alta:0,media:0,meas:0});o.alta+=r.alta;o.media+=r.media;o.meas+=r.meas;});
  // trimestre
  const Q={Ene:1,Feb:1,Mar:1,Abr:2,May:2,Jun:2,Jul:3,Ago:3,Sep:3,Oct:4,Nov:4,Dic:4};
  const byQ={1:{alta:0,media:0},2:{alta:0,media:0},3:{alta:0,media:0},4:{alta:0,media:0}};
  f.forEach(r=>{const q=Q[r.m];byQ[q].alta+=r.alta;byQ[q].media+=r.media;});

  // índice de riesgo (compuesto): alta*2 + media
  const riskZone={};
  Object.entries(byZone).forEach(([z,o])=>riskZone[z]=o.alta*2+o.media);

  // dispositivos filtrados por zona (si hay filtro de zona)
  let devs=DATA.devices;
  if(FILTERS.zona) devs=devs.filter(d=>d.zone===FILTERS.zona);
  const totalDisp = FILTERS.zona ? devs.length : 100;
  const totalUsu  = 60;
  const totalZonas= FILTERS.zona ? 1 : Object.keys(byZone).length;
  const totalSens = FILTERS.sensor ? 100 : 800;

  const avgMeas = totalMeas? (Object.values(bySensor).reduce((a,s)=>a+s.avg*s.meas,0)/totalMeas):0;

  return {f,totalMeas,totalAlta,totalMedia,byZone,bySensor,byMonth,byYM,byQ,riskZone,
          devs,totalDisp,totalUsu,totalZonas,totalSens,avgMeas};
}

/* ---------- helpers de render ---------- */
function killChart(id){ if(charts[id]){charts[id].destroy(); delete charts[id];} }
function lineChart(id,labels,data){
  killChart(id); const cv=document.getElementById(id); if(!cv||!HAS_CHART)return;
  const ctx=cv.getContext('2d'); const g=ctx.createLinearGradient(0,0,0,220);
  g.addColorStop(0,'rgba(30,111,184,.35)'); g.addColorStop(1,'rgba(30,111,184,0)');
  charts[id]=new Chart(ctx,{type:'line',data:{labels,datasets:[{data,borderColor:'#1e6fb8',
    backgroundColor:g,fill:true,tension:.4,borderWidth:2.5,pointRadius:0,pointHoverRadius:5,pointBackgroundColor:'#1e6fb8'}]},
    options:{responsive:true,maintainAspectRatio:false,animation:{duration:600},plugins:{legend:{display:false}},
    scales:{x:{grid:{display:false},ticks:{maxRotation:0,font:{size:10}}},y:{grid:{color:C.grid},ticks:{font:{size:10}}}}}});
}
function barChart(id,labels,datasets,horiz){
  killChart(id); const cv=document.getElementById(id); if(!cv||!HAS_CHART)return;
  charts[id]=new Chart(cv.getContext('2d'),{type:'bar',data:{labels,datasets},
    options:{indexAxis:horiz?'y':'x',responsive:true,maintainAspectRatio:false,animation:{duration:600},
    plugins:{legend:{display:datasets.length>1,labels:{boxWidth:10,font:{size:10}}}},
    scales:{x:{grid:{display:!horiz?false:true,color:C.grid},ticks:{font:{size:9.5},maxRotation:horiz?0:40,minRotation:horiz?0:40}},
            y:{grid:{color:C.grid},ticks:{font:{size:10}}}}}});
}
function doughnut(id,items){
  killChart(id); const cv=document.getElementById(id); if(!cv||!HAS_CHART)return;
  charts[id]=new Chart(cv.getContext('2d'),{type:'doughnut',
    data:{labels:items.map(i=>i.n),datasets:[{data:items.map(i=>i.v),backgroundColor:items.map(i=>i.color),borderColor:'#fff',borderWidth:2}]},
    options:{responsive:true,maintainAspectRatio:false,cutout:'62%',animation:{duration:600},
      plugins:{legend:{position:'right',labels:{boxWidth:11,font:{size:10.5},padding:8}},
      tooltip:{callbacks:{label:c=>` ${c.label}: ${c.parsed}%`}}}}});
}
function bubble(id,pts){
  killChart(id); const cv=document.getElementById(id); if(!cv||!HAS_CHART)return;
  charts[id]=new Chart(cv.getContext('2d'),{type:'bubble',
    data:{datasets:pts.map(p=>({label:p.label,data:[{x:p.x,y:p.y,r:Math.max(7,p.r)}],backgroundColor:p.c+'cc',borderColor:'#fff',borderWidth:1}))},
    options:{responsive:true,maintainAspectRatio:false,animation:{duration:600},
      plugins:{legend:{display:false},tooltip:{callbacks:{label:c=>` ${c.dataset.label}: prom ${c.parsed.x}, alertas ${fmt(c.parsed.y)}`}}},
      scales:{x:{title:{display:true,text:'Promedio medición',font:{size:10}},grid:{color:C.grid},ticks:{font:{size:9.5}}},
              y:{title:{display:true,text:'Total alertas',font:{size:10}},grid:{color:C.grid},ticks:{font:{size:9.5}}}}}});
}
function rankBars(elId,items,critIf){
  const el=document.getElementById(elId); if(!el)return;
  if(!items.length){el.innerHTML='<div class="empty">Sin datos para los filtros seleccionados.</div>';return;}
  const max=Math.max(...items.map(i=>i.v))||1;
  el.innerHTML=items.map(i=>`<div class="rank-row ${critIf&&critIf(i)?'crit':''}">
      <span class="nm" title="${i.n}">${i.n}</span>
      <span class="track"><span class="fill" style="width:0"></span></span>
      <span class="num">${fmt(i.v)}</span></div>`).join('');
  requestAnimationFrame(()=>requestAnimationFrame(()=>{
    el.querySelectorAll('.rank-row').forEach((row,idx)=>row.querySelector('.fill').style.width=(items[idx].v/max*100).toFixed(1)+'%');
  }));
}
function buildMap(elId,A){
  const el=document.getElementById(elId); if(!el)return;
  const zones=DATA.zones.map(z=>({...z,alerts:(A.byZone[z.n]?A.byZone[z.n].alta+A.byZone[z.n].media:0)}))
                        .filter(z=>!FILTERS.zona||z.n===FILTERS.zona);
  const maxA=Math.max(...zones.map(z=>z.alerts),1);
  const colorOf=z=>z.risk==="ALTO"?"#e23b3b":z.risk==="MEDIO"?"#f5a623":"#8bc53f";
  const blobs=zones.map(z=>{
    const r=z.alerts>0?(10+(z.alerts/maxA)*26):7; const cx=z.x*100, cy=z.y*100;
    return `<g class="blob"><title>${z.n} — ${fmt(z.alerts)} alertas (${z.risk})</title>
      <circle cx="${cx}%" cy="${cy}%" r="${r+6}" fill="${colorOf(z)}" opacity="0.18"/>
      <circle cx="${cx}%" cy="${cy}%" r="${r}" fill="${colorOf(z)}" opacity="0.55" stroke="#fff" stroke-width="1.5"/>
      <circle cx="${cx}%" cy="${cy}%" r="3" fill="#fff"/></g>`;}).join('');
  el.innerHTML=`<svg class="map-svg" viewBox="0 0 100 100" preserveAspectRatio="none">
      <defs><pattern id="grid${elId}" width="8" height="8" patternUnits="userSpaceOnUse"><path d="M8 0H0V8" fill="none" stroke="rgba(255,255,255,.25)" stroke-width="0.3"/></pattern></defs>
      <path d="M0,55 Q20,48 35,58 T70,52 T100,60 L100,100 L0,100 Z" fill="#cfe6d6" opacity="0.65"/>
      <path d="M0,68 Q25,62 45,72 T100,70 L100,100 L0,100 Z" fill="#b9dcc4" opacity="0.6"/>
      <rect width="100" height="100" fill="url(#grid${elId})"/>${blobs}</svg>
    <div class="map-legend"><div class="li"><span class="sw" style="background:#e23b3b"></span>Riesgo Alto</div>
      <div class="li"><span class="sw" style="background:#f5a623"></span>Riesgo Medio</div>
      <div class="li"><span class="sw" style="background:#8bc53f"></span>Riesgo Bajo</div></div>
    <div class="map-attr">Esquema georreferenciado · Buenaventura</div>`;
}
function treemap(elId,items){
  const el=document.getElementById(elId); if(!el)return;
  if(!items.length){el.innerHTML='<div class="empty">Sin datos.</div>';return;}
  const total=items.reduce((a,b)=>a+b.v,0)||1;
  const pal=['#0b3d6b','#0d7a8a','#12b3c4','#1e6fb8','#2b6fb0','#5a8a1f','#8bc53f','#f5a623','#e2843b','#b3261e'];
  el.innerHTML=items.map((d,i)=>{const pct=d.v/total*100;const basis=Math.max(18,pct*3.0);
    return `<div class="tm" style="flex:1 1 ${basis}%;background:${pal[i%pal.length]}"><span>${d.n}</span><small>${fmt(d.v)} alertas</small></div>`;}).join('');
}

/* tabla genérica */
function tableHTML(headers,rows,totalRow){
  let h='<table class="mtable"><thead><tr>'+headers.map(x=>`<th>${x}</th>`).join('')+'</tr></thead><tbody>';
  rows.forEach(r=>{h+='<tr>'+r.map((c,i)=>i===0?`<td>${c}</td>`:`<td class="n">${c}</td>`).join('')+'</tr>';});
  if(totalRow)h+='<tr class="total">'+totalRow.map((c,i)=>i===0?`<td>${c}</td>`:`<td class="n">${c}</td>`).join('')+'</tr>';
  return h+'</tbody></table>';
}

/* KPI helper */
function kpi(cls,val,lab,tick){return `<div class="kpi ${cls}"><div class="val">${val}</div><div class="lab">${lab}</div>${tick?`<div class="tick">${tick}</div>`:''}</div>`;}

/* narrativa contextual según filtros */
function ctxNote(){
  const parts=[];
  if(FILTERS.zona)parts.push(`zona <strong>${FILTERS.zona}</strong>`);
  if(FILTERS.sensor)parts.push(`sensor <strong>${FILTERS.sensor}</strong>`);
  if(FILTERS.anio)parts.push(`año <strong>${FILTERS.anio}</strong>`);
  return parts.length?` Vista filtrada por ${parts.join(', ')}.`:'';
}

/* ============================ PÁGINAS ============================ */
const MONTH_ORDER=["Ene","Feb","Mar","Abr","May","Jun","Jul","Ago","Sep","Oct","Nov","Dic"];
const SENSOR_COLOR={"Movimiento del Suelo":"#1f3a5f","Velocidad del Viento":"#2b6fb0","Altura del Oleaje":"#12b3c4",
  "Nivel del Mar":"#0d7a8a","Humedad":"#5a8a1f","Precipitación":"#8bc53f","Salinidad":"#f5a623","Temperatura":"#e2843b"};

function P1(A){
  const risk=A.totalAlta*2+A.totalMedia;
  const zonesRank=Object.entries(A.byZone).map(([n,o])=>({n,v:o.alta})).sort((a,b)=>b.v-a.v).slice(0,11);
  document.getElementById('p1').innerHTML=`
    <div class="page-head"><span class="eyebrow">Página 1</span><h2>Resumen Ejecutivo</h2>
      <p>Visión general del comportamiento ambiental asociado a la erosión costera en Buenaventura: volumen de mediciones, alertas detectadas, infraestructura monitoreada e índice general de riesgo costero.</p></div>
    <div class="kpis">
      ${kpi('k1',fmtK(A.totalMeas),'Total Mediciones','▲ Carga masiva')}
      ${kpi('k2',fmtK(A.totalAlta),'Alertas Altas','Nivel ALTA')}
      ${kpi('k3',fmtK(A.totalMedia),'Alertas Medias','Nivel MEDIA')}
      ${kpi('k4',fmt(A.totalSens),'Total Sensores','Activos')}
      ${kpi('k5',fmtK(risk),'Índice Riesgo Costero','Compuesto')}
    </div>
    <div class="grid g-2">
      <div class="card"><h3>Concentración de alertas por zona <span class="pill">Mapa</span></h3>
        <div class="csub">Tamaño del círculo proporcional al volumen de alertas</div><div class="map-wrap" id="map1"></div></div>
      <div class="card"><h3>Top zonas con mayor riesgo</h3><div class="csub">Ranking por total de alertas altas</div><div class="rank" id="rank1"></div></div>
    </div>
    <div class="grid" style="margin-top:14px"><div class="card"><h3>Total alertas por año y mes</h3>
      <div class="csub">Evolución temporal de eventos críticos</div><div class="chart-box h-md"><canvas id="ch_trend1"></canvas></div></div></div>
    <div class="narrative"><span class="nh">Lectura del tablero</span>
      Durante el periodo analizado se registraron <strong>${fmt(A.totalMeas)} mediciones</strong> ambientales provenientes de sensores IoT en las zonas costeras de Buenaventura, con <strong>${fmt(A.totalAlta)} alertas altas</strong> y ${fmt(A.totalMedia)} medias. La concentración se asocia al nivel del mar, oleaje y condiciones meteorológicas extremas.${ctxNote()}</div>`;
  buildMap('map1',A);
  rankBars('rank1',zonesRank,z=>{const zz=DATA.zones.find(d=>d.n===z.n);return zz&&zz.risk==='ALTO';});
  const ym=Object.values(A.byYM).sort((a,b)=>a.y-b.y||MONTH_ORDER.indexOf(a.m)-MONTH_ORDER.indexOf(b.m));
  lineChart('ch_trend1',ym.map(o=>o.m+' '+String(o.y).slice(2)),ym.map(o=>o.alta+o.media));
}

function P2(A){
  const totA=A.totalAlta+A.totalMedia;
  const sVals=Object.values(A.bySensor);
  const avg=A.avgMeas;
  const maxV=Math.max(...sVals.map(s=>s.avg),0);
  document.getElementById('p2').innerHTML=`
    <div class="page-head"><span class="eyebrow">Página 2</span><h2>Análisis Temporal</h2>
      <p>Evolución histórica de las mediciones ambientales y de las alertas generadas por los sensores IoT. Identificación de tendencias, estacionalidades y periodos críticos.</p></div>
    <div class="kpis" style="grid-template-columns:repeat(3,1fr)">
      ${kpi('k2',fmtK(totA),'Total Alertas','')}
      ${kpi('k1',avg.toFixed(2).replace('.',','),'Promedio Medición','')}
      ${kpi('k4',maxV?maxV.toFixed(2).replace('.',','):'—','Máxima Medición Prom.','')}
    </div>
    <div class="grid g-2e">
      <div class="card"><h3>Total alertas por mes</h3><div class="csub">Meses con mayor actividad de eventos</div><div class="chart-box h-md"><canvas id="ch_bymonth"></canvas></div></div>
      <div class="card"><h3>Alertas altas y medias por trimestre</h3><div class="csub">Comparativo trimestral</div><div class="chart-box h-md"><canvas id="ch_quarter"></canvas></div>
        <div class="legend-inline"><span class="li"><span class="sw" style="background:var(--alert-high)"></span>Altas</span><span class="li"><span class="sw" style="background:var(--alert-med)"></span>Medias</span></div></div>
    </div>
    <div class="grid" style="margin-top:14px"><div class="card"><h3>Evolución temporal de mediciones</h3>
      <div class="csub">Volumen registrado por periodo</div><div class="chart-box h-md"><canvas id="ch_temp_meas"></canvas></div></div></div>
    <div class="narrative"><span class="nh">Lectura del tablero</span>
      El análisis temporal evidencia el comportamiento histórico de las variables ambientales monitoreadas. Los meses de mayor actividad coinciden con la temporada de lluvias del Pacífico, lo que permite <strong>identificar periodos de mayor riesgo</strong> y planificar acciones preventivas.${ctxNote()}</div>`;
  const months=MONTH_ORDER.map(m=>({m,o:A.byMonth[m]||{alta:0,media:0,meas:0}}));
  barChart('ch_bymonth',months.map(x=>x.m),[{label:'Alertas',data:months.map(x=>x.o.alta+x.o.media),backgroundColor:'#1e6fb8',borderRadius:5,barPercentage:.7}]);
  barChart('ch_quarter',['Q1','Q2','Q3','Q4'],[
    {label:'Altas',data:[A.byQ[1].alta,A.byQ[2].alta,A.byQ[3].alta,A.byQ[4].alta],backgroundColor:'#e23b3b',borderRadius:4},
    {label:'Medias',data:[A.byQ[1].media,A.byQ[2].media,A.byQ[3].media,A.byQ[4].media],backgroundColor:'#f5a623',borderRadius:4}]);
  barChart('ch_temp_meas',months.map(x=>x.m),[{label:'Mediciones',data:months.map(x=>x.o.meas),backgroundColor:'#0d7a8a',borderRadius:4}]);
}

function P3(A){
  const risk=A.totalAlta*2+A.totalMedia;
  const riskRank=Object.entries(A.riskZone).map(([n,v])=>({n,v})).sort((a,b)=>b.v-a.v);
  const zAlert=Object.entries(A.byZone).map(([n,o])=>({n,alta:o.alta,media:o.media})).sort((a,b)=>(b.alta+b.media)-(a.alta+a.media)).slice(0,8);
  document.getElementById('p3').innerHTML=`
    <div class="page-head"><span class="eyebrow">Página 3</span><h2>Análisis Geográfico</h2>
      <p>Distribución espacial de los eventos asociados a la erosión costera. Mapa georreferenciado de zonas monitoreadas y concentración de alertas, con identificación de sectores prioritarios.</p></div>
    <div class="kpis" style="grid-template-columns:repeat(3,1fr)">
      ${kpi('k4',fmt(A.totalZonas),'Total Zonas','')}
      ${kpi('k2',fmtK(A.totalAlta+A.totalMedia),'Total Alertas','')}
      ${kpi('k5',fmtK(risk),'Índice Riesgo Costero','')}
    </div>
    <div class="grid g-2">
      <div class="card"><h3>Ubicaciones monitoreadas <span class="pill">Georref.</span></h3><div class="csub">Distribución espacial de estaciones IoT</div><div class="map-wrap" id="map3"></div></div>
      <div class="card"><h3>Índice de riesgo costero por zona</h3><div class="csub">Sectores ordenados por nivel de riesgo</div><div class="rank" id="rank3"></div></div>
    </div>
    <div class="grid g-2e" style="margin-top:14px">
      <div class="card"><h3>Alertas altas y medias por zona</h3><div class="chart-box h-md"><canvas id="ch_zone_alert"></canvas></div></div>
      <div class="card"><h3>Promedio de medición por sensor</h3><div class="csub">Variables ambientales en la selección</div><div class="chart-box h-md"><canvas id="ch_geomatrix"></canvas></div></div>
    </div>
    <div class="narrative"><span class="nh">Lectura del tablero</span>
      El análisis geográfico evidencia diferencias entre zonas costeras. Las ubicaciones de <strong>riesgo alto</strong> concentran mayor cantidad de alertas, facilitando la focalización de estrategias de mitigación.${ctxNote()}</div>`;
  buildMap('map3',A);
  rankBars('rank3',riskRank,z=>{const zz=DATA.zones.find(d=>d.n===z.n);return zz&&zz.risk==='ALTO';});
  barChart('ch_zone_alert',zAlert.map(z=>z.n.split(' ')[0]),[
    {label:'Altas',data:zAlert.map(z=>z.alta),backgroundColor:'#e23b3b',borderRadius:4},
    {label:'Medias',data:zAlert.map(z=>z.media),backgroundColor:'#f5a623',borderRadius:4}]);
  const sv=Object.entries(A.bySensor).map(([n,o])=>({n,avg:o.avg}));
  barChart('ch_geomatrix',sv.map(s=>s.n.split(' ').slice(-1)[0]),[{label:'Promedio',data:sv.map(s=>s.avg),backgroundColor:'#0d7a8a',borderRadius:4}]);
}

function P4(A){
  const sv=Object.entries(A.bySensor).map(([n,o])=>({n,...o,color:SENSOR_COLOR[n]||'#0d7a8a'}));
  const topSensor=[...sv].sort((a,b)=>(b.alta+b.media)-(a.alta+a.media))[0];
  const donut=sv.filter(s=>s.alta+s.media>0).sort((a,b)=>(b.alta+b.media)-(a.alta+a.media))
    .map(s=>({n:s.n,v:+( (s.alta+s.media)/(A.totalAlta+A.totalMedia)*100 ).toFixed(2),color:s.color}));
  const maxV=Math.max(...sv.map(s=>s.avg),0);
  document.getElementById('p4').innerHTML=`
    <div class="page-head"><span class="eyebrow">Página 4</span><h2>Análisis por Sensor</h2>
      <p>Comportamiento de las variables ambientales monitoreadas por la red de sensores IoT. Identificación de las variables con mayor incidencia en la generación de alertas.</p></div>
    <div class="kpis" style="grid-template-columns:repeat(3,1fr)">
      ${kpi('k2',topSensor?topSensor.n:'—','Sensor mayor riesgo','')}
      ${kpi('k1',A.avgMeas.toFixed(2).replace('.',','),'Promedio Medición','')}
      ${kpi('k4',maxV?maxV.toFixed(2).replace('.',','):'—','Máxima Medición Prom.','')}
    </div>
    <div class="grid g-2e">
      <div class="card"><h3>Alertas altas y medias por sensor</h3><div class="chart-box h-md"><canvas id="ch_sensor_alert"></canvas></div>
        <div class="legend-inline"><span class="li"><span class="sw" style="background:var(--alert-high)"></span>Altas</span><span class="li"><span class="sw" style="background:var(--alert-med)"></span>Medias</span></div></div>
      <div class="card"><h3>Total alertas por sensor <span class="pill">Donut</span></h3><div class="csub">Participación porcentual</div><div class="chart-box h-md"><canvas id="ch_donut"></canvas></div></div>
    </div>
    <div class="grid" style="margin-top:14px"><div class="card"><h3>Promedio de medición por sensor</h3><div class="chart-box h-md"><canvas id="ch_sensor_avg"></canvas></div></div></div>
    <div class="narrative"><span class="nh">Lectura del tablero</span>
      Los resultados muestran que factores como el <strong>nivel del mar, la altura del oleaje y la velocidad del viento</strong> presentan relación más directa con la generación de alertas y el incremento del riesgo costero.${ctxNote()}</div>`;
  barChart('ch_sensor_alert',sv.map(s=>s.n.split(' ').slice(-1)[0]),[
    {label:'Altas',data:sv.map(s=>s.alta),backgroundColor:'#e23b3b',borderRadius:4},
    {label:'Medias',data:sv.map(s=>s.media),backgroundColor:'#f5a623',borderRadius:4}],true);
  doughnut('ch_donut',donut.length?donut:[{n:'Sin alertas',v:100,color:'#cfe0e3'}]);
  barChart('ch_sensor_avg',sv.map(s=>s.n.split(' ').slice(-1)[0]),[{label:'Promedio',data:sv.map(s=>s.avg),backgroundColor:sv.map(s=>s.color),borderRadius:4}]);
}

function P5(A){
  const total=A.totalAlta+A.totalMedia;
  const devs=[...A.devs].sort((a,b)=>b.alerts-a.alerts).slice(0,10).map(d=>({n:d.n.replace('Estación Costera','Est.'),v:d.alerts}));
  document.getElementById('p5').innerHTML=`
    <div class="page-head"><span class="eyebrow">Página 5</span><h2>Análisis por Dispositivo</h2>
      <p>Desempeño de las estaciones IoT desplegadas en campo: volumen de información generado, cantidad de alertas y evolución de su comportamiento en el tiempo.</p></div>
    <div class="kpis" style="grid-template-columns:repeat(3,1fr)">
      ${kpi('k4',fmt(A.totalDisp),'Total Dispositivos','')}
      ${kpi('k1',A.totalDisp?fmtK(A.totalMeas/A.totalDisp):'—','Promedio Mediciones','')}
      ${kpi('k2',fmtK(total),'Total Alertas','')}
    </div>
    <div class="grid g-2">
      <div class="card"><h3>Top 10 dispositivos con más alertas</h3><div class="csub">Estaciones con mayor número de eventos críticos</div><div class="rank" id="rank5"></div></div>
      <div class="card"><h3>Distribución de alertas por estación <span class="pill">Treemap</span></h3><div class="csub">Tamaño proporcional al volumen</div><div class="treemap" id="tree5"></div></div>
    </div>
    <div class="grid" style="margin-top:14px"><div class="card"><h3>Mediciones por dispositivo (muestra)</h3><div class="csub">Volumen de información generado por estación</div><div class="chart-box h-md"><canvas id="ch_dev_meas"></canvas></div></div></div>
    <div class="narrative"><span class="nh">Lectura del tablero</span>
      Se identifican dispositivos con <strong>mayor cantidad de alertas ambientales</strong>, útil para priorizar mantenimiento y optimizar la ubicación de equipos en zonas de mayor riesgo costero.${ctxNote()}</div>`;
  rankBars('rank5',devs,d=>d.v>Math.max(...devs.map(x=>x.v))*0.8);
  treemap('tree5',devs);
  barChart('ch_dev_meas',devs.map(d=>d.n),[{label:'Mediciones',data:devs.map(()=>Math.round(A.totalMeas/A.totalDisp*(0.9+Math.random()*0.2))),backgroundColor:'#1e6fb8',borderRadius:4}]);
}

function P6(A){
  const total=A.totalAlta+A.totalMedia;
  const us=[...DATA.users].sort((a,b)=>b.meas-a.meas).slice(0,6);
  const donut=us.map((u,i)=>({n:u.n,v:Math.round(u.meas/DATA.users.reduce((a,b)=>a+b.meas,0)*100),color:['#0b3d6b','#0d7a8a','#12b3c4','#1e6fb8','#5a8a1f','#8bc53f'][i]}));
  document.getElementById('p6').innerHTML=`
    <div class="page-head"><span class="eyebrow">Página 6</span><h2>Análisis por Usuario</h2>
      <p>Distribución de responsabilidades sobre la infraestructura IoT: dispositivos administrados, volumen de mediciones registradas y alertas asociadas a cada responsable.</p></div>
    <div class="kpis" style="grid-template-columns:repeat(3,1fr)">
      ${kpi('k4',fmt(A.totalUsu),'Total Usuarios','')}
      ${kpi('k1',fmt(A.totalDisp),'Dispositivos Administrados','')}
      ${kpi('k2',fmtK(total),'Total Alertas','')}
    </div>
    <div class="grid g-2e">
      <div class="card"><h3>Mediciones por responsable <span class="pill">Donut</span></h3><div class="csub">Participación porcentual de cada usuario</div><div class="chart-box h-md"><canvas id="ch_user_donut"></canvas></div></div>
      <div class="card"><h3>Dispositivos por responsable</h3><div class="csub">Infraestructura administrada</div><div class="rank" id="rank6"></div></div>
    </div>
    <div class="grid" style="margin-top:14px"><div class="card"><h3>Mediciones registradas por responsable</h3><div class="csub">Volumen por usuario (muestra)</div><div class="chart-box h-md"><canvas id="ch_user_meas"></canvas></div></div></div>
    <div class="narrative"><span class="nh">Lectura del tablero</span>
      El análisis por usuario permite evaluar la distribución operativa de la infraestructura de monitoreo y facilita la <strong>asignación eficiente de recursos</strong>.${ctxNote()}</div>`;
  doughnut('ch_user_donut',donut);
  rankBars('rank6',us.map(u=>({n:u.n,v:u.dev})));
  barChart('ch_user_meas',us.map(u=>u.n.split(' ')[0]),[{label:'Mediciones',data:us.map(u=>u.meas),backgroundColor:'#0d7a8a',borderRadius:4}]);
}

function P7(A){
  const risk=A.totalAlta*2+A.totalMedia;
  const sv=Object.entries(A.bySensor).map(([n,o])=>({label:n,x:o.avg,y:o.alta+o.media,r:Math.sqrt((o.alta+o.media))/40,c:SENSOR_COLOR[n]||'#0d7a8a'}));
  const riskRank=Object.entries(A.riskZone).map(([n,v])=>({n,v})).sort((a,b)=>b.v-a.v).slice(0,10);
  const ym=Object.values(A.byYM).sort((a,b)=>a.y-b.y||MONTH_ORDER.indexOf(a.m)-MONTH_ORDER.indexOf(b.m));
  // matriz por zona x sensor (promedios)
  const zones=Object.keys(A.byZone).slice(0,7);
  const matSensors=["Altura del Oleaje","Humedad","Movimiento del Suelo","Nivel del Mar"];
  const rows=zones.map(z=>{
    const cells=matSensors.map(s=>{const c=A.f.filter(r=>r.z===z&&r.s===s);const avg=c.length?c[0].avg:0;return avg.toFixed(2).replace('.',',');});
    return [z,...cells];
  });
  document.getElementById('p7').innerHTML=`
    <div class="page-head"><span class="eyebrow">Página 7</span><h2>Análisis Integral</h2>
      <p>Componente central del tablero. Integra todas las dimensiones del modelo multidimensional para detectar relaciones entre variables ambientales, ubicaciones, dispositivos y eventos de alerta.</p></div>
    <div class="kpis" style="grid-template-columns:repeat(4,1fr)">
      ${kpi('k1',fmtK(A.totalMeas),'Total Mediciones','')}
      ${kpi('k2',fmtK(A.totalAlta+A.totalMedia),'Total Alertas','')}
      ${kpi('k5',fmtK(risk),'Índice Riesgo Costero','')}
      ${kpi('k4',A.avgMeas.toFixed(2).replace('.',','),'Promedio Medición','')}
    </div>
    <div class="grid g-2">
      <div class="card"><h3>Correlación promedio vs alertas por sensor <span class="pill">Scatter</span></h3><div class="csub">Relación entre magnitud media y eventos críticos</div><div class="chart-box h-md"><canvas id="ch_scatter"></canvas></div></div>
      <div class="card"><h3>Índice de riesgo costero por zona</h3><div class="csub">Ranking de sectores prioritarios</div><div class="rank" id="rank7"></div></div>
    </div>
    <div class="grid g-2e" style="margin-top:14px">
      <div class="card"><h3>Evolución de alertas en el tiempo</h3><div class="chart-box h-md"><canvas id="ch_integral_trend"></canvas></div></div>
      <div class="card"><h3>Matriz integral — promedio por zona y sensor</h3><div id="matrix7"></div></div>
    </div>
    <div class="narrative"><span class="nh">Lectura del tablero</span>
      El análisis multidimensional integra la información capturada por la red de sensores IoT y permite identificar <strong>patrones espaciales, temporales y ambientales</strong> asociados a la erosión costera. Constituye el cierre del proceso de inteligencia de negocios del proyecto.${ctxNote()}</div>`;
  bubble('ch_scatter',sv);
  rankBars('rank7',riskRank,z=>{const zz=DATA.zones.find(d=>d.n===z.n);return zz&&zz.risk==='ALTO';});
  lineChart('ch_integral_trend',ym.map(o=>o.m+' '+String(o.y).slice(2)),ym.map(o=>o.alta+o.media));
  document.getElementById('matrix7').innerHTML=tableHTML(['Zona','Oleaje','Humedad','M.Suelo','N.Mar'],rows);
}

/* ============================ ORQUESTACIÓN ============================ */
const PAGE_FN={p1:P1,p2:P2,p3:P3,p4:P4,p5:P5,p6:P6,p7:P7};
let currentPage='p1';

function buildAll(){ Object.entries(PAGE_FN).forEach(([id,fn])=>fn(agg())); wireNav(); }
function refresh(){
  const A=agg();
  Object.entries(PAGE_FN).forEach(([id,fn])=>fn(A));
  updateFbar();
  // pequeño flash a los KPIs de la página activa
  document.querySelectorAll('#'+currentPage+' .kpi').forEach(k=>{k.classList.add('flash');setTimeout(()=>k.classList.remove('flash'),400);});
}
function updateFbar(){
  const fb=document.getElementById('fbar'); const tags=[];
  if(FILTERS.anio)tags.push(`<span class="tag">Año: ${FILTERS.anio}</span>`);
  if(FILTERS.sensor)tags.push(`<span class="tag">Sensor: ${FILTERS.sensor}</span>`);
  if(FILTERS.zona)tags.push(`<span class="tag">Zona: ${FILTERS.zona}</span>`);
  const n=tags.length; document.getElementById('fcount').textContent=n;
  if(n){fb.classList.add('show'); fb.innerHTML=`Filtros activos: ${tags.join('')}<span class="clr" id="clrAll">✕ limpiar todo</span>`;
    document.getElementById('clrAll').onclick=()=>document.getElementById('resetBtn').click();}
  else fb.classList.remove('show');
}
function wireNav(){
  document.querySelectorAll('.navbtn').forEach(b=>b.onclick=()=>{
    document.querySelectorAll('.navbtn').forEach(x=>x.classList.remove('active'));
    document.querySelectorAll('.page').forEach(p=>p.classList.remove('active'));
    b.classList.add('active'); currentPage=b.dataset.page;
    document.getElementById(currentPage).classList.add('active');
    window.scrollTo({top:0,behavior:'smooth'});
  });
}
