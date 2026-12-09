(() => {
  const cfg = window.MMD_CONFIG || {};
  const ready = cfg.supabaseUrl?.startsWith('https://') && cfg.supabaseAnonKey && !cfg.supabaseAnonKey.includes('YOUR_');
  if (!ready || !window.supabase) {
    console.info('MMD: add your Supabase URL and anon/publishable key in mmd-config.js to enable applications and live content.');
    return;
  }
  const db = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey);
  const wa = cfg.whatsappNumber || '27645582706';
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

  // Website application forms: persist first, then open WhatsApp with a reference number.
  document.querySelectorAll('form[onsubmit*="sendWA"]').forEach(form => {
    form.removeAttribute('onsubmit');
    form.addEventListener('submit', async e => {
      e.preventDefault();
      const v = id => document.getElementById(id)?.value?.trim() || '';
      const submit = form.querySelector('[type="submit"]');
      const waWindow = window.open('about:blank', '_blank');
      const old = submit?.textContent;
      if (submit) { submit.disabled = true; submit.textContent = 'Submitting…'; }
      const ref = 'MMD-' + Math.random().toString(36).slice(2,8).toUpperCase();
      const payload = {reference_code:ref,first_name:v('fname'),last_name:v('lname'),phone:v('phone'),email:v('email')||null,plan_name:v('product')||'General enquiry',message:v('message')||null,source:'Website'};
      try {
        const {error} = await db.from('applications').insert(payload);
        if (error) throw error;
        const msg = ['Hello MMD, I have submitted an enquiry on your website.','Application ref: '+ref,'Name: '+payload.first_name+' '+payload.last_name,'Phone: '+payload.phone,'Email: '+(payload.email||'Not provided'),'Plan: '+payload.plan_name,'Message: '+(payload.message||'None')].join('\n');
        if (waWindow) { waWindow.location.href = `https://wa.me/${wa}?text=${encodeURIComponent(msg)}`; } else { alert('Your application was saved. Please open WhatsApp and contact MMD with reference '+ref+'.'); }
        alert(`Thank you. Your application has been saved (reference ${ref}). WhatsApp will open so you can send the message to MMD.`);
        form.reset();
      } catch(err) {
        console.error(err);
        if (waWindow) waWindow.close(); alert('We could not save your application right now. Please try again or contact MMD on WhatsApp.');
      } finally { if (submit) {submit.disabled=false;submit.textContent=old||'Continue to WhatsApp →';} }
    });
  });

  // Live plan cards (managed from the admin page).
  async function loadPlans(){
    const target = document.querySelector('.plan-grid'); if(!target) return;
    const {data,error}=await db.from('plans').select('*').eq('published',true).order('sort_order').order('created_at');
    if(error || !data?.length) return;
    const burial=data.filter(p=>(p.category||'').toLowerCase().includes('burial'));
    const display=burial.length?burial:data;
    target.innerHTML=display.map(p=>`<article class="plan-card ${p.featured?'popular':''}">${p.image_url?`<img class="plan-card-image" loading="lazy" src="${esc(p.image_url)}" alt="${esc(p.name)}">`:``}<span class="plan-tag">${esc(p.category||'MMD PLAN')}</span><h3>${esc(p.name)}</h3><div class="price">${p.price!=null?'R'+Number(p.price).toLocaleString('en-ZA'):'Contact us'} <small>/ ${esc(p.price_label||'month')}</small></div>${p.benefit?`<p class="cash-benefit">${esc(p.benefit)}</p>`:''}<ul>${(Array.isArray(p.features)?p.features:[]).map(x=>`<li>${esc(x)}</li>`).join('')}</ul><a class="btn ${p.featured?'btn-white':'btn-light'}" href="#${document.getElementById('apply')?'apply':'contact'}" data-plan="${esc(p.name)}">Enquire now →</a></article>`).join('');
    target.querySelectorAll('[data-plan]').forEach(a=>a.addEventListener('click',()=>{const s=document.getElementById('product');if(s){let o=[...s.options].find(x=>x.text.includes(a.dataset.plan));if(!o){o=new Option(a.dataset.plan,a.dataset.plan);s.add(o)}s.value=o.value;}}));
    const presidential=data.find(p=>(p.category||'').toLowerCase().includes('presidential'));
    if(presidential){const box=document.querySelector('#presidential .president-price, .president-price');if(box){const h=box.querySelector('h3');const price=box.querySelector('.price');if(h)h.textContent=presidential.name;if(price)price.innerHTML=`${presidential.price==null?'Contact':('R'+Number(presidential.price).toLocaleString('en-ZA'))}<small style="font-size:.9rem;letter-spacing:0"> / ${esc(presidential.price_label||'month')}</small>`;}}
    const cash=data.find(p=>(p.category||'').toLowerCase().includes('cash'));
    if(cash){const cashBox=document.querySelector('#cash .cash-amount');if(cashBox&&cash.benefit)cashBox.textContent=cash.benefit;}
  }
  loadPlans();

  async function loadPublicSettings(){
    const {data}=await db.from('site_content').select('value').eq('key','public_settings').maybeSingle();
    const v=data?.value||{};const number=v.whatsapp||wa;
    if(number){document.querySelectorAll('a[href*="wa.me/"]').forEach(a=>{try{const u=new URL(a.href);u.pathname='/'+number;a.href=u.toString()}catch(_){}})}
    const phones=[v.phone1,v.phone2].filter(Boolean);
    if(phones.length){const phoneLinks=[...document.querySelectorAll('a[href^="tel:"]')];phoneLinks.forEach((a,i)=>{const raw=phones[i%phones.length];a.href='tel:'+raw.replace(/[^0-9+]/g,'');a.textContent=raw;});}
    document.querySelectorAll('.contact-detail').forEach(block=>{const label=block.querySelector('b')?.textContent?.toLowerCase()||'';const value=block.querySelector('span');if(!value)return;if(label.includes('call'))value.innerHTML=phones.map(esc).join('<br>');else if(label.includes('whatsapp'))value.textContent=number.replace(/^(27)/,'0');else if(label.includes('find')||label.includes('location'))value.textContent=v.location||value.textContent;});
    if(v.location){document.querySelectorAll('.topline-inner span:first-child').forEach(el=>{if(el.textContent.includes('Gaba'))el.textContent='📍 '+v.location;});}
  }
  loadPublicSettings();

  async function loadPresidentialPackage(){
    const host=document.getElementById('presidentialPackageInclusions');
    if(!host)return;
    const {data,error}=await db.from('site_content').select('value').eq('key','presidential_package').maybeSingle();
    if(error){console.warn('MMD: could not load Presidential Package inclusions',error);return;}
    const items=Array.isArray(data?.value?.inclusions)?data.value.inclusions:[];
    if(!items.length)return;
    host.replaceChildren(...items.map(item=>{
      const span=document.createElement('span');
      span.textContent=String(item);
      return span;
    }));
  }

  loadPresidentialPackage();

  // Gallery images and video posts. Uploaded MP4 files play directly on the MMD website.
  async function loadGallery(){
    const host=document.getElementById('mmd-live-gallery'); if(!host) return;
    const {data,error}=await db.from('gallery').select('title,caption,image_url').eq('published',true).order('sort_order').order('created_at',{ascending:false});
    if(error || !data?.length){host.innerHTML='<p>Our gallery will be updated soon.</p>';return;}
    host.innerHTML=data.map((g,i)=>`<article class="mmd-gallery-card"><button class="mmd-gallery-open" type="button" data-gallery-index="${i}" aria-label="View ${esc(g.title)}"><img loading="lazy" src="${esc(g.image_url)}" alt="${esc(g.title)}"></button><div><h3>${esc(g.title)}</h3><p>${esc(g.caption||'')}</p></div></article>`).join('');
    let viewer=document.getElementById('mmd-gallery-viewer');
    if(!viewer){viewer=document.createElement('div');viewer.id='mmd-gallery-viewer';viewer.className='mmd-gallery-viewer';viewer.setAttribute('role','dialog');viewer.setAttribute('aria-modal','true');viewer.setAttribute('aria-label','Photo gallery');viewer.innerHTML=`<button type="button" class="mmd-gallery-close" aria-label="Close gallery">×</button><button type="button" class="mmd-gallery-prev" aria-label="Previous photo">‹</button><figure><img alt=""><figcaption></figcaption></figure><button type="button" class="mmd-gallery-next" aria-label="Next photo">›</button><div class="mmd-gallery-count"></div>`;document.body.appendChild(viewer);}
    let current=0;const photo=viewer.querySelector('figure img'),caption=viewer.querySelector('figcaption'),count=viewer.querySelector('.mmd-gallery-count');
    const showPhoto=(n)=>{current=(n+data.length)%data.length;const item=data[current];photo.src=item.image_url;photo.alt=item.title||'MMD gallery photo';caption.textContent=[item.title,item.caption].filter(Boolean).join(' — ');count.textContent=`${current+1} / ${data.length}`;};
    const closeViewer=()=>{viewer.classList.remove('is-open');document.body.classList.remove('mmd-gallery-lock');photo.removeAttribute('src');};
    host.querySelectorAll('[data-gallery-index]').forEach(btn=>btn.addEventListener('click',()=>{showPhoto(Number(btn.dataset.galleryIndex));viewer.classList.add('is-open');document.body.classList.add('mmd-gallery-lock');viewer.querySelector('.mmd-gallery-close').focus();}));
    viewer.querySelector('.mmd-gallery-close').onclick=closeViewer;
    viewer.querySelector('.mmd-gallery-prev').onclick=()=>showPhoto(current-1);
    viewer.querySelector('.mmd-gallery-next').onclick=()=>showPhoto(current+1);
    viewer.onclick=e=>{if(e.target===viewer)closeViewer();};
    if(!viewer.dataset.keysBound){viewer.dataset.keysBound='1';document.addEventListener('keydown',e=>{if(!viewer.classList.contains('is-open'))return;if(e.key==='Escape')closeViewer();if(e.key==='ArrowLeft')showPhoto(current-1);if(e.key==='ArrowRight')showPhoto(current+1);});}
  }
  function socialVideoInfo(raw,platform){if(platform==='direct'||/\.(mp4|webm|ogg|mov)(?:$|[?#])/i.test(raw))return {platform:'Direct video',type:'file',src:raw};try{const u=new URL(raw),h=u.hostname.toLowerCase().replace(/^www\./,'');if(h==='youtu.be'){const id=u.pathname.split('/').filter(Boolean)[0];return id?{platform:'YouTube',src:`https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}`} : null;}if(['youtube.com','m.youtube.com'].includes(h)){let id=u.searchParams.get('v');if(!id)id=u.pathname.match(/\/(?:shorts|embed|live)\/([^/?]+)/)?.[1];return id?{platform:'YouTube',src:`https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}`} : null;}if(h==='tiktok.com'){const id=u.pathname.match(/\/video\/(\d+)/)?.[1];return id?{platform:'TikTok',src:`https://www.tiktok.com/player/v1/${id}`} : null;}if(h==='vimeo.com'){const id=u.pathname.match(/\/(\d+)/)?.[1];return id?{platform:'Vimeo',src:`https://player.vimeo.com/video/${id}`} : null;}if(h==='instagram.com'){const m=u.pathname.match(/\/(?:p|reel|tv)\/([^/]+)/);return m?{platform:'Instagram',src:`https://www.instagram.com/${u.pathname.split('/').filter(Boolean)[0]}/${m[1]}/embed`}:null;}if(['facebook.com','m.facebook.com','fb.watch'].includes(h))return {platform:'Facebook',src:`https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(u.href)}&show_text=false&width=560`};return null;}catch(_){return null;}}
  function visitorKey(){let k='mmd_video_visitor';try{let v=localStorage.getItem(k);if(!v){v=crypto.randomUUID();localStorage.setItem(k,v)}return v}catch(_){return crypto.randomUUID()}}
  const visitorId=visitorKey();
  async function loadSocialVideos(){const host=document.getElementById('mmd-social-videos');if(!host)return;const {data,error}=await db.from('social_videos').select('id,title,description,video_url,platform,created_at').eq('published',true).order('sort_order').order('created_at',{ascending:false});if(error||!data?.length){host.innerHTML='<p>Videos and updates will appear here soon.</p>';return;}
    const ids=data.map(v=>v.id);const [{data:likes},{data:comments}]=await Promise.all([db.from('social_video_likes').select('video_id,visitor_id').in('video_id',ids),db.from('social_video_comments').select('id,video_id,display_name,comment,created_at').in('video_id',ids).eq('approved',true).order('created_at',{ascending:false})]);
    host.innerHTML=data.map(v=>{const n=(likes||[]).filter(x=>x.video_id===v.id).length,liked=(likes||[]).some(x=>x.video_id===v.id&&x.visitor_id===visitorId),cs=(comments||[]).filter(x=>x.video_id===v.id);const info=socialVideoInfo(v.video_url,v.platform);const player=info?.type==='file'?`<div class="mmd-video-frame"><video controls playsinline preload="metadata" title="${esc(v.title)}"><source src="${esc(info.src)}" type="${/\.webm(?:$|[?#])/i.test(info.src)?'video/webm':/\.ogg(?:$|[?#])/i.test(info.src)?'video/ogg':'video/mp4'}">Your browser does not support HTML5 video.</video></div>`:info?`<div class="mmd-video-frame"><iframe src="${esc(info.src)}" title="${esc(v.title)}" loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></div>`:`<div class="mmd-video-unavailable">This source cannot be embedded. Ask the owner to upload the original MP4 so it can play directly here.</div>`;return `<article class="mmd-social-card" data-video-card="${v.id}">${player}<div class="mmd-social-body"><h3>${esc(v.title)}</h3><p>${esc(v.description||'')}</p><div class="mmd-social-actions"><button type="button" class="mmd-like ${liked?'is-liked':''}" data-like-video="${v.id}" aria-pressed="${liked}" ${liked?'disabled':''}>♥ <span>${n}</span> ${liked?'Liked':'Like'}</button><span>${cs.length} comments</span></div><form class="mmd-comment-form" data-comment-form="${v.id}"><input name="name" maxlength="50" required placeholder="Your name" aria-label="Your name"><input name="comment" maxlength="500" required placeholder="Write a comment…" aria-label="Write a comment"><button type="submit">Comment</button></form><div class="mmd-comments">${cs.map(c=>`<div class="mmd-comment"><b>${esc(c.display_name)}</b><p>${esc(c.comment)}</p></div>`).join('')||'<p class="mmd-no-comments">No approved comments yet.</p>'}</div></div></article>`}).join('');
    host.querySelectorAll('[data-like-video]').forEach(b=>b.onclick=async()=>{b.disabled=true;const id=b.dataset.likeVideo;const was=b.getAttribute('aria-pressed')==='true';if(was){b.disabled=true;return;}const result=await db.from('social_video_likes').insert({video_id:id,visitor_id:visitorId});if(result.error)console.error(result.error);await loadSocialVideos()});
    host.querySelectorAll('[data-comment-form]').forEach(f=>f.onsubmit=async e=>{e.preventDefault();const name=f.elements.name.value.trim(),comment=f.elements.comment.value.trim(),btn=f.querySelector('button');if(!name||!comment)return;btn.disabled=true;const {error:err}=await db.from('social_video_comments').insert({video_id:f.dataset.commentForm,display_name:name,comment,approved:false});btn.disabled=false;if(err){alert('Your comment could not be submitted. Please try again.');console.error(err)}else{f.reset();alert('Thank you. Your comment was submitted for review before it appears publicly.')}});
  }
  loadGallery();loadSocialVideos();
})();
