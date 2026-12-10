const {buildSchedule,published,PAGOS_REALES,LIQUIDACIONES,MESES}=require('../mortgage-engine.js');
const date=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
const round=n=>Math.round(n*100)/100;
module.exports=(req,res)=>{
res.setHeader('Cache-Control','no-store');
res.setHeader('Access-Control-Allow-Origin','https://tarjetas-y-consumos.vercel.app');
if(req.method!=='GET'){res.setHeader('Allow','GET');return res.status(405).json({schemaVersion:1,error:'method_not_allowed'});}
try{
const now=new Date(), today=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Argentina/Buenos_Aires',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
const rows=buildSchedule(published.inf/100,published.uva);
const installments=rows.map(r=>({number:r.mes,period:date(r.d10).slice(0,7),dueDate:date(r.debito),uva:round(r.cuotaARS/r.uvaReal),amountArs:round(r.cuotaARS),status:r.pagoReal?'paid':date(r.debito)<today?'overdue_pending':'projected',paidAmountArs:r.pagoReal?PAGOS_REALES[r.idx].monto:null,paidDate:r.pagoReal?date(PAGOS_REALES[r.idx].fecha):null,confirmedAmountArs:LIQUIDACIONES[r.idx]?.monto??null,amountSource:r.pagoReal?'BNA_payment':r.liquidada?'BNA_statement':'inflation_projection'}));
if(installments.length!==MESES||new Set(installments.map(x=>x.period)).size!==MESES||installments.some(x=>!Number.isFinite(x.amountArs)||x.amountArs<=0||!Number.isFinite(x.uva)||x.uva<=0))throw Error('invalid schedule');
const paid=installments.filter(x=>x.status==='paid').length;
return res.status(200).json({schemaVersion:1,updatedAt:now.toISOString(),dataAsOf:published.uvaDate,currency:'ARS',uvaReference:{value:published.uva,date:published.uvaDate,live:false},loan:{totalInstallments:MESES,paidInstallments:paid,remainingInstallments:MESES-paid},assumptions:{monthlyInflationPercent:published.inf,scope:'published_default',localBrowserOverridesIncluded:false,source:'BCRA referencia manual; BNA liquidaciones y pagos; proyección inflación fija',calendar:'Calendario existente, cobertura parcial',staleUva:true},installments});
}catch{return res.status(503).json({schemaVersion:1,error:'projection_unavailable'});}
};