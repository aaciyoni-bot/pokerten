function playerHistoryDayStart(value, nextDay=false) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return null;
  const [year,month,day] = value.split('-').map(Number), check = new Date(Date.UTC(year,month-1,day));
  if (check.getUTCFullYear()!==year || check.getUTCMonth()!==month-1 || check.getUTCDate()!==day) return null;
  const target = Date.UTC(year,month-1,day+(nextDay?1:0));
  const formatter = new Intl.DateTimeFormat('en-GB', {timeZone:'Asia/Jerusalem',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
  let epoch = target;
  for(let i=0;i<3;i++) {
    const parts = Object.fromEntries(formatter.formatToParts(new Date(epoch)).filter(p=>p.type!=='literal').map(p=>[p.type,Number(p.value)]));
    epoch = target - (Date.UTC(parts.year,parts.month-1,parts.day,parts.hour,parts.minute,parts.second)-epoch);
  }
  return epoch;
}
