const header=document.querySelector('.sc-hdr');
const toggle=header.querySelector('.menu-toggle');
const nav=header.querySelector('#main-nav');
const mobile=matchMedia('(max-width:760px)');
function setOpen(open,focusToggle=false){
  header.classList.toggle('menu-open',open);
  toggle.setAttribute('aria-expanded',String(open));
  toggle.setAttribute('aria-label',open?'Close menu':'Open menu');
  if(focusToggle)toggle.focus();
}
header.classList.add('navigation-ready');
toggle.addEventListener('click',()=>setOpen(toggle.getAttribute('aria-expanded')!=='true'));
nav.addEventListener('click',event=>{if(event.target.closest('a'))setOpen(false);});
document.addEventListener('keydown',event=>{if(event.key==='Escape'&&toggle.getAttribute('aria-expanded')==='true')setOpen(false,true);});
document.addEventListener('click',event=>{if(!header.contains(event.target))setOpen(false);});
header.addEventListener('focusout',event=>{if(event.relatedTarget&&!header.contains(event.relatedTarget))setOpen(false);});
mobile.addEventListener('change',()=>setOpen(false));
for(const link of nav.querySelectorAll('a'))if(new URL(link.href).pathname===location.pathname)link.setAttribute('aria-current','page');
