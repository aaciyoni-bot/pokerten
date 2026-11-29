'use strict';
const fs=require('node:fs'),path=require('node:path');
const babel=require('../tests/ui/node_modules/@babel/core');
const root=path.resolve(__dirname,'..');
const read=name=>fs.readFileSync(path.join(root,name),'utf8');
function once(source,anchor,replacement){
  if(source.split(anchor).length!==2)throw Error('The shared report template changed: '+anchor.slice(0,45));
  return source.replace(anchor,()=>replacement);
}
// Share the existing read-only workbook calculations and numeric XLSX writer.
// This entry accepts a single prepared office sheet instead of fetching any data.
let workbook=read('src/settlement-export.js');
workbook=once(workbook,'function createFile(data,options){\n const report=buildReport(data,options);','function createFile(report){');
workbook=once(workbook,'function download(data,options){\n const {blob,filename}=createFile(data,options)', 'function downloadReport(report){\n const {blob,filename}=createFile(report)');
workbook=once(workbook,' const total=`<row r='," const total=!report.totals?'':`<row r=");
workbook=once(workbook,'global.PokerSettlementExcel={createFile,download};','global.ClubculationWorkbook={buildReport,downloadReport};');
const code=babel.transformSync(read('src/clubculation.jsx'),{plugins:[require('../tests/ui/node_modules/@babel/plugin-transform-react-jsx')],comments:true,compact:false}).code;
const result='// Generated from the read-only workbook model and src/clubculation.jsx.\n'+workbook+'\n'+code+'\n';
const target=path.join(root,'assets/js/clubculation.js');
if(process.argv.includes('--check')){if(fs.readFileSync(target,'utf8')!==result)throw Error('Regenerate the CLUBCULATION client');}
else fs.writeFileSync(target,result);
