// Leave the designed placeholders visible if WebGL or a remote model is unavailable.
const cards=[...document.querySelectorAll('.feature-model[data-model]')];
function supportsWebGL(){try{const canvas=document.createElement('canvas');const context=canvas.getContext('webgl2')||canvas.getContext('webgl');if(!context)return false;context.getExtension('WEBGL_lose_context')?.loseContext();return true;}catch{return false;}}
if(cards.length&&supportsWebGL()){
 try{
  await import('https://cdn.jsdelivr.net/npm/@google/model-viewer@4.1.0/dist/model-viewer.min.js');
  await customElements.whenDefined('model-viewer');
  const attach=card=>{
   const viewer=document.createElement('model-viewer');
   viewer.setAttribute('src',card.dataset.model);
   viewer.setAttribute('alt',card.dataset.label);
   viewer.setAttribute('camera-controls','');
   viewer.setAttribute('touch-action','pan-y');
   viewer.setAttribute('shadow-intensity','1');
   viewer.setAttribute('interaction-prompt','none');
   viewer.setAttribute('loading','lazy');
   viewer.addEventListener('load',()=>card.classList.add('model-ready'),{once:true});
   viewer.addEventListener('error',()=>{card.classList.remove('model-ready');viewer.remove();},{once:true});
   card.append(viewer);
  };
  if('IntersectionObserver' in window){const observer=new IntersectionObserver(entries=>entries.forEach(e=>{if(e.isIntersecting){observer.unobserve(e.target);attach(e.target);}}),{rootMargin:'160px'});cards.forEach(card=>observer.observe(card));}else cards.forEach(attach);
 }catch{/* A static fallback is always visible. */}
}