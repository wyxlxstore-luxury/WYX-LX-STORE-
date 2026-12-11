const demoProducts = [
  {id:1,name:"Écouteurs Nova X",category:"TECHNOLOGIE",price:85,icon:"🎧"},
  {id:2,name:"Sneakers Galaxy",category:"MODE & STYLE",price:120,icon:"👟"},
  {id:3,name:"Montre Éclipse",category:"ACCESSOIRES",price:160,icon:"⌚"},
  {id:4,name:"Parfum Étoile",category:"BEAUTÉ",price:95,icon:"🧴"},
  {id:5,name:"Sac Orion",category:"MODE & STYLE",price:110,icon:"👜"},
  {id:6,name:"Lampe Aurora",category:"MAISON",price:70,icon:"💡"}
];
const money = n => `${n.toLocaleString("fr-FR")} HTG`;
const grid = document.getElementById("productGrid");
let cart = [];
function renderProducts(){
  grid.innerHTML = demoProducts.map(p=>`<article class="product-card"><div class="product-visual">${p.icon}</div><div class="product-info"><small>${p.category}</small><h3>${p.name}</h3><div class="product-row"><strong>${money(p.price)}</strong><button class="add-button" data-add="${p.id}">+ AJOUTER</button></div></div></article>`).join("");
}
function renderCart(){
  document.getElementById("cartCount").textContent = cart.reduce((s,p)=>s+p.qty,0);
  document.getElementById("cartItems").innerHTML = cart.length ? cart.map(p=>`<div class="cart-line"><span>${p.name} × ${p.qty}</span><strong>${money(p.price*p.qty)}</strong><button data-remove="${p.id}">Retirer</button></div>`).join("") : '<p class="empty-cart">Votre panier est encore vide.</p>';
  document.getElementById("cartTotal").textContent = money(cart.reduce((s,p)=>s+p.price*p.qty,0));
}
function toast(message){const el=document.getElementById("toast");el.textContent=message;el.classList.add("show");setTimeout(()=>el.classList.remove("show"),2200)}
grid.addEventListener("click",e=>{const id=Number(e.target.dataset.add);if(!id)return;const p=demoProducts.find(x=>x.id===id);const existing=cart.find(x=>x.id===id);existing?existing.qty++:cart.push({...p,qty:1});renderCart();toast(`${p.name} ajouté au panier`)});
document.getElementById("cartItems").addEventListener("click",e=>{const id=Number(e.target.dataset.remove);if(!id)return;cart=cart.filter(p=>p.id!==id);renderCart()});
const drawer=document.getElementById("cartDrawer"),overlay=document.getElementById("overlay");
function openCart(){drawer.classList.add("open");overlay.classList.add("show");drawer.setAttribute("aria-hidden","false")}
function closeCart(){drawer.classList.remove("open");overlay.classList.remove("show");drawer.setAttribute("aria-hidden","true")}
document.getElementById("cartOpen").addEventListener("click",openCart);
document.getElementById("cartClose").addEventListener("click",closeCart);
overlay.addEventListener("click",closeCart);
document.getElementById("checkout").addEventListener("click",()=>toast("Le paiement sera configuré lors de la prochaine étape."));
renderProducts();renderCart();

// Ambient star field
const canvas=document.getElementById("stars"),ctx=canvas.getContext("2d");let stars=[];
function resize(){canvas.width=innerWidth*devicePixelRatio;canvas.height=innerHeight*devicePixelRatio;ctx.setTransform(devicePixelRatio,0,0,devicePixelRatio,0,0);stars=Array.from({length:Math.min(110,Math.floor(innerWidth/8))},()=>({x:Math.random()*innerWidth,y:Math.random()*innerHeight,r:Math.random()*1.4+.2,a:Math.random(),s:Math.random()*.008+.002}))}
function draw(){ctx.clearRect(0,0,innerWidth,innerHeight);for(const p of stars){p.a+=p.s;if(p.a>1||p.a<.15)p.s*=-1;ctx.fillStyle=`rgba(200,220,255,${p.a})`;ctx.beginPath();ctx.arc(p.x,p.y,p.r,0,Math.PI*2);ctx.fill()}requestAnimationFrame(draw)}
addEventListener("resize",resize);resize();draw();

// Seasonal digital snow
const snow=document.getElementById("snow");
for(let i=0;i<32;i++){const f=document.createElement("span");f.className="flake";f.textContent=Math.random()>.5?"✦":"❄";f.style.left=Math.random()*100+"%";f.style.fontSize=(8+Math.random()*12)+"px";f.style.animationDuration=(9+Math.random()*15)+"s";f.style.animationDelay=(-Math.random()*20)+"s";snow.appendChild(f)}
