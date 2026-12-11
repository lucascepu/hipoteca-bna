const CAPITAL      = 172124984.96;
// Último UVA oficial cargado (BCRA). Si cambia la fecha, pisa el valor guardado en el navegador.
const UVA_REF_FECHA = '2026-11-12', UVA_REF_VALOR = 2193.45;
const UVA_CUOTA1   = 2185.48;        // UVA al 10/11/2026 (BCRA, vencimiento): el BNA convierte con el UVA del vencimiento, no el del día del débito
const CAPITAL_UVAS = 80670.86;      // capital en UVAs fijado en el contrato (no depende del UVA de hoy)
const TC_CONTRATO  = 1545;           // TC ARS/USD al cierre del contrato (fijo)
const SPREAD    = 0.06;
const MESES     = 360;
const TEM       = SPREAD / 12; // BNA: tasa mensual proporcional TNA/12 (verificado contra amortización 80,31 UVAs)
const PRIMERA   = new Date(2026, 10, 10); // 10/11/2026
const FIRMA     = new Date(2026, 8, 28);  // 28/09/2026 — otorgamiento
// BNA usa año comercial 360 días para interés proporcional del primer período
const DIAS_PRIMER_PERIODO = Math.round((PRIMERA - FIRMA) / 86400000); // 43 días

// ─── Feriados argentinos ──────────────────────────────────────────────────────
const INAMOVIBLES = ['01-01','05-01','05-25','07-09','12-08','12-25'];
const EXTRA = {
  2026: ['01-02','03-04','03-05','04-02','04-03','06-20','07-09','08-17','10-12','11-20'],
  2027: ['02-12','02-15','04-01','04-02','06-21','08-16','10-11','11-22','12-08'],
  2028: ['02-28','03-01','03-29','03-30','06-19','08-21','10-16','11-20'],
  2029: ['02-16','02-19','04-18','04-19','06-18','08-20','10-15','11-19'],
  2030: ['03-04','03-05','04-18','04-19','06-17','08-19','10-14','11-18'],
  2031: ['02-24','02-25','04-17','04-18','06-16','08-18','10-13','11-17'],
  2032: ['02-09','02-10','04-01','04-02','06-21','08-16','10-11','11-15'],
  2033: ['02-28','03-01','04-21','04-22','06-20','08-15','10-10','11-21'],
  2034: ['02-13','02-14','04-06','04-07','06-19','08-21','10-09','11-20'],
  2035: ['03-04','03-05','04-19','04-20','06-18','08-19','10-08','11-19'],
  2036: ['02-18','02-19','04-10','04-11','06-16','08-18','10-13','11-17'],
};

function isFeriado(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth()+1).padStart(2,'0');
  const d = String(date.getDate()).padStart(2,'0');
  const md = `${m}-${d}`;
  if (INAMOVIBLES.includes(md)) return true;
  const extras = EXTRA[y] || [];
  return extras.includes(md);
}

function isWeekend(date) { return date.getDay() === 0 || date.getDay() === 6; }

function nextHabil(date) {
  let d = new Date(date);
  while (isWeekend(d) || isFeriado(d)) { d.setDate(d.getDate()+1); }
  return d;
}

function fechaDebito(mesIdx) {
  const d = new Date(PRIMERA);
  d.setMonth(d.getMonth() + mesIdx);
  return nextHabil(d);
}

function dia10(mesIdx) {
  const d = new Date(PRIMERA);
  d.setMonth(d.getMonth() + mesIdx);
  return new Date(d.getFullYear(), d.getMonth(), 10);
}

const PAGOS_REALES = {
  0: { fecha: new Date(2026, 10, 12), monto: 1439027.99 },
  1: { fecha: new Date(2026, 11, 11), monto: 1082146.57 },
};

// Liquidaciones BNA confirmadas, independientes del débito real.
const LIQUIDACIONES = {1:{monto:1082146.57,capital:180580.11,interes:901566.46,fecha:'2026-12-10'}};
// ─── Schedule builder ─────────────────────────────────────────────────────────
function buildSchedule(infMensual, uvaActual, {paidSet=new Set(),segsMap=new Map(),uvasMap=new Map()}={}) {
  const cuotaBaseUVAs = CAPITAL_UVAS * TEM / (1 - Math.pow(1+TEM, -MESES));
  let capUVAs = CAPITAL_UVAS;
  let uvaIdx  = 1.0;
  const schedule = [];
  for (let i = 0; i < MESES; i++) {
    if (i > 0) uvaIdx *= (1 + infMensual);
    const uvaHoy    = uvaActual * uvaIdx;
    // Override UVA real if user set it
    // Cuota 1: UVA del 10/11/2026 (ya publicado por BCRA; implícito en el cálculo del BNA del 26/10)
    const pr        = PAGOS_REALES[i];
    let   uvaReal   = uvasMap.has(i) ? uvasMap.get(i) : (i === 0 ? UVA_CUOTA1 : uvaHoy);
    // Cuota 1 (i=0): BNA calcula interés proporcional (TNA/360 × días entre firma y 1er vto)
    // La amortización es la misma que en sistema francés normal (cuota_base - int_mensual_normal)
    const intMensualNormal = capUVAs * TEM;
    const intUVAs   = i === 0
      ? capUVAs * (SPREAD / 360) * DIAS_PRIMER_PERIODO
      : intMensualNormal;
    const amortUVAs = cuotaBaseUVAs - intMensualNormal; // siempre amort francesa
    capUVAs        -= amortUVAs; // el saldo en UVAs no se ajusta por inflación: ya está en UVAs
    const cuotaTotalUVAs = amortUVAs + intUVAs; // para i=0: amort_normal + int_proporcional
    if (pr || LIQUIDACIONES[i]) uvaReal = (pr || LIQUIDACIONES[i]).monto / cuotaTotalUVAs; // UVA implícito del débito real
    const cuotaARS  = pr ? pr.monto : LIQUIDACIONES[i]?.monto ?? cuotaTotalUVAs * uvaReal;
    const intARS    = LIQUIDACIONES[i]?.interes ?? intUVAs * uvaReal;
    const amortARS  = LIQUIDACIONES[i]?.capital ?? amortUVAs * uvaReal;
    const capARS    = capUVAs * uvaReal;
    const d10       = dia10(i);
    const debito    = pr ? pr.fecha : fechaDebito(i);
    const esFer     = !pr && debito.getTime() !== d10.getTime();
    const seguro    = segsMap.has(i) ? segsMap.get(i) : 0;
    schedule.push({
      idx: i,
      mes: i+1,
      d10, debito, esFer,
      uvaHoy, uvaReal,
      cuotaBaseUVAs,
      cuotaARS, intARS, amortARS, capARS,
      seguro,
      total: cuotaARS + seguro,
      paid: paidSet.has(i) || !!pr,
      pagoReal: !!pr, liquidada: !!LIQUIDACIONES[i],
    });
  }
  return schedule;
}

const published = Object.freeze({inf:2,uva:UVA_REF_VALOR,uvaDate:UVA_REF_FECHA});
if(typeof module !== 'undefined') module.exports={buildSchedule,published,PAGOS_REALES,LIQUIDACIONES,MESES};
