const {buildSchedule,published,PAGOS_REALES,MESES} = require('../mortgage-engine.js');
const date = d => [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
const round = n => Math.round((n+Number.EPSILON)*100)/100;
module.exports = function(req,res) {
 res.setHeader('Cache-Control','no-store');
 if(req.method !== 'GET') {res.setHeader('Allow','GET');return res.status(405).json({schemaVersion:1,error:'method_not_allowed'});}
 try {
 const now = new Date(); const today = new Intl.DateTimeFormat('en-CA',{timeZone:'America/Argentina/Buenos_Aires',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
 const rows = buildSchedule(published.inf/100,published.uva);
 const installments = rows.map(r=>({number:r.mes,period:date(r.d10).slice(0,7),dueDate:date(r.debito),uva:round(r.cuotaARS/r.uvaReal),amountArs:round(r.cuotaARS),status:r.pagoReal?'paid':date(r.debito)<today?'overdue_pending':'projected',paidAmountArs:r.pagoReal?PAGOS_REALES[r.idx].monto:null,paidDate:r.pagoReal?date(PAGOS_REALES[r.idx].fecha):null}));
 if(installments.length!==MESES || new Set(installments.map(r=>r.period)).size!==MESES || installments.some(r=>!Number.isFinite(r.amountArs)||r.amountArs<=0||!Number.isFinite(r.uva)||r.uva<=0)) throw Error('invalid schedule');
 const paid=installments.filter(r=>r.status==='paid').length;
 return res.status(200).json({schemaVersion:1,updatedAt:now.toISOString(),dataAsOf:published.uvaDate,currency:'ARS',uvaReference:{value:published.uva,date:published.uvaDate},loan:{totalInstallments:MESES,paidInstallments:paid,remainingInstallments:MESES-paid},assumptions:{monthlyInflationPercent:published.inf,scope:'published_default',localBrowserOverridesIncluded:false,source:'Dashboard Hipoteca BNA; referencia UVA BCRA cargada manualmente; pagos confirmados BNA',calendar:'Calendario existente; feriados futuros parciales',uvaReferenceIsLive:false},installments});
 } catch {return res.status(503).json({schemaVersion:1,error:'projection_unavailable'});}
};
