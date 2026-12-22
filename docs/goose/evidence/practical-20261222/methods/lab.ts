import {convertToExcalidrawElements, exportToSvg, serializeAsJSON, FONT_FAMILY} from '@excalidraw/excalidraw';
import v1 from './lab-v1.json';import v2 from './lab-v2.json';
const version=new URLSearchParams(location.search).get('v')==='1'?v1:v2;
const skeleton=version.elements.filter((e:any)=>!['cameraUpdate','delete','restoreCheckpoint'].includes(e.type)).map((e:any)=>e.label?{...e,label:{textAlign:'center',verticalAlign:'middle',...e.label}}:e);
const elements=convertToExcalidrawElements(skeleton as any,{regenerateIds:false}).map((e:any)=>e.type==='text'?{...e,fontFamily:FONT_FAMILY.Helvetica??2}:e);
const appState={viewBackgroundColor:'#ffffff',exportBackground:true} as any;
const svg=await exportToSvg({elements:elements as any,appState,files:null,exportPadding:24,skipInliningFonts:true});
document.getElementById('canvas')!.replaceChildren(svg);
(window as any).labExport={svg:new XMLSerializer().serializeToString(svg),scene:serializeAsJSON(elements,appState,{},'local'),elementCount:elements.length,texts:elements.filter(e=>e.type==='text').map((e:any)=>e.text),viewBox:svg.getAttribute('viewBox')};
