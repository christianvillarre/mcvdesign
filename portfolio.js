const player=document.querySelector('#player');
const error=document.querySelector('#video-error');
// Hold the playlist preview on a real frame, rather than its black opening.
document.querySelectorAll('.timed-thumbnail').forEach(thumbnail=>{
  const seekToPreview=()=>{
    const requested=Number(thumbnail.dataset.time);
    const target=Number.isFinite(thumbnail.duration)
      ? Math.min(requested,Math.max(0,thumbnail.duration-0.1)) : requested;
    thumbnail.currentTime=target;
  };
  thumbnail.muted=true;
  thumbnail.addEventListener('loadedmetadata',seekToPreview,{once:true});
  thumbnail.addEventListener('seeked',()=>thumbnail.pause());
  if(thumbnail.readyState>=1)seekToPreview();
});
document.querySelectorAll('.video-option').forEach(button=>button.addEventListener('click',()=>{
  document.querySelectorAll('.video-option').forEach(option=>option.setAttribute('aria-pressed',String(option===button)));
  player.pause();error.hidden=true;
  player.poster=button.dataset.poster;
  player.src=button.dataset.video;
  document.querySelector('#video-direct').href=button.dataset.video;
  player.setAttribute('aria-label',button.dataset.title+' project video');
  document.querySelector('#video-title').textContent=button.dataset.title;
  document.querySelector('#video-category').textContent=button.dataset.category;
  document.querySelector('#video-description').textContent=button.dataset.description;
  if(window.ScrollTrigger)requestAnimationFrame(()=>ScrollTrigger.refresh());
  player.load();player.play().catch(()=>{});
}));
player.addEventListener('error',()=>{error.hidden=false});
player.querySelector('source').addEventListener('error',()=>{error.hidden=false});
const dialog=document.querySelector('#lightbox');
document.addEventListener('click',event=>{
  const button=event.target.closest('[data-full]');if(!button)return;
  const image=document.querySelector('#lightbox-image');image.src=button.dataset.full;image.alt=button.dataset.caption;
  document.querySelector('#lightbox-caption').textContent=button.dataset.caption;
  const projectLink=document.querySelector('#lightbox-project');
  projectLink.hidden=!button.dataset.projectUrl;
  if(button.dataset.projectUrl){
    projectLink.href=button.dataset.projectUrl;
  }else{
    projectLink.removeAttribute('href');
  }
  dialog.showModal();
});
document.querySelector('#close-lightbox').addEventListener('click',()=>dialog.close());
dialog.addEventListener('click',event=>{if(event.target===dialog){const r=dialog.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)dialog.close()}});
document.querySelector('#year').textContent=new Date().getFullYear();

// Keep the page usable when the animation CDN is unavailable.
if(window.gsap && window.ScrollTrigger){
  gsap.registerPlugin(ScrollTrigger);
  const motion=gsap.matchMedia();
  motion.add('(prefers-reduced-motion: no-preference)',()=>{
    gsap.timeline({defaults:{duration:0.85,ease:'power3.out'}})
      .from('header',{y:-18,opacity:0})
      .from('.intro>.eyebrow',{y:16,opacity:0},0.15)
      .from('h1',{y:48,opacity:0},0.25)
      .from('.profile',{y:24,opacity:0},0.4)
      .from('.index',{y:12,opacity:0},0.55);
    gsap.utils.toArray('.section').forEach(section=>{
      gsap.from(section.querySelector('.section-heading'),{
        y:24,opacity:0,duration:0.7,ease:'power3.out',
        scrollTrigger:{trigger:section,start:'top 92%',once:true}
      });
      const items=section.querySelectorAll('.featured, aside, .web-grid>figure, .photo-placeholder, .photo-grid>.gallery-image');
      gsap.from(items,{
        y:36,opacity:0,duration:0.85,stagger:0.12,ease:'power3.out',
        scrollTrigger:{trigger:items[0],start:'top 92%',once:true}
      });
    });
    gsap.from('.contact>a',{
      y:32,opacity:0,duration:1,ease:'power3.out',
      scrollTrigger:{trigger:'.contact',start:'top 90%',once:true}
    });
  });
  window.addEventListener('load',()=>ScrollTrigger.refresh(),{once:true});
  if(document.fonts)document.fonts.ready.then(()=>ScrollTrigger.refresh());
}
