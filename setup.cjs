// Run explicitly from a clean checkout. The devkit is a source workspace.
const {execFileSync}=require('node:child_process');
const path=require('node:path');
const fs=require('node:fs');
const kit=path.join(__dirname,'devkit');
function npm(cwd,...args){
 execFileSync(process.execPath,[process.env.npm_execpath,...args],{cwd,stdio:'inherit'});
}
if(!fs.existsSync(kit)){
 execFileSync('git',['clone','--depth','1','https://github.com/openai/sign-in-with-chatgpt-devkit.git',kit],{stdio:'inherit'});
}
npm(kit,'ci','--ignore-scripts');
npm(kit,'run','build','-w','@siwc/local');
npm(__dirname,'install','--no-save','./devkit/packages/local');
import('@siwc/local').then(m=>{
 if(typeof m.createChatGPT!=='function')throw Error('Unexpected development kit version.');
 console.log('ChatGPT kit installed. Start ContentOS with npm start.');
});
