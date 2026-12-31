'use strict';
const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('studioDisk',{
 pick:name=>ipcRenderer.invoke('export-stream','pick',name),
 write:data=>ipcRenderer.invoke('export-stream','write',data),
 seek:n=>ipcRenderer.invoke('export-stream','seek',n),
 finish:()=>ipcRenderer.invoke('export-stream','finish'),
 abort:()=>ipcRenderer.invoke('export-stream','abort')
});
contextBridge.exposeInMainWorld('chatPlan',{
 login:()=>ipcRenderer.invoke('contentos-plan','login'),
 logout:()=>ipcRenderer.invoke('contentos-plan','logout'),
 status:()=>ipcRenderer.invoke('contentos-plan','status'),
 ask:input=>ipcRenderer.invoke('contentos-plan','ask',input)
});
