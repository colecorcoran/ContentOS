const fs=require('node:fs');
const html=fs.readFileSync('index.html','utf8')
 .replace('<link rel="stylesheet" href="shell.css">',()=>'<style>'+fs.readFileSync('shell.css','utf8')+'</style>')
 .replaceAll('src="icon.png"','src="data:image/png;base64,'+fs.readFileSync('icon.png').toString('base64')+'"')
 .replace(/<script src="([a-z0-9]+\.js)"><\/script>/g,(_,name)=>'<script>'+fs.readFileSync(name,'utf8')+'</script>');
if(html.includes('<script src='))throw Error('Missing inline script');
fs.writeFileSync('ContentOS.html',html);
