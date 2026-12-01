#!/usr/bin/env node
/**
 * build.js — 生成带密码加密门的发布页 index.html
 * 用法: node build.js <源HTML路径> <密码> [输出路径=index.html]
 * 算法: AES-256-CBC，密钥 = PBKDF2(密码, salt, 150000, SHA-256)，载荷 = base64(salt16 + iv16 + 密文)
 * 解密由浏览器 Web Crypto 完成，密码不落盘、不进仓库。
 */
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const [,, srcPath, password, outArg] = process.argv;
if (!srcPath || !password) {
  console.error('用法: node build.js <源HTML路径> <密码> [输出路径]');
  process.exit(1);
}
const outPath = outArg || path.join(__dirname, 'index.html');

const html = fs.readFileSync(srcPath, 'utf8');
const salt = crypto.randomBytes(16);
const iv = crypto.randomBytes(16);
const key = crypto.pbkdf2Sync(password, salt, 150000, 32, 'sha256');
const cipher = crypto.createCipheriv('aes-256-cbc', key, iv);
const ct = Buffer.concat([cipher.update(Buffer.from(html, 'utf8')), cipher.final()]);
const payload = Buffer.concat([salt, iv, ct]).toString('base64');

const page = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="robots" content="noindex, nofollow">
<title>研发助手 · 访问验证</title>
<style>
  :root{--brand:#1d4ed8;--ink:#1f2937;--muted:#6b7280;--line:#e5e7eb;--soft:#eef2ff;--err:#dc2626;}
  *{box-sizing:border-box;margin:0;padding:0;}
  body{min-height:100vh;display:flex;align-items:center;justify-content:center;background:#f6f7f9;font-family:"Microsoft YaHei","PingFang SC",sans-serif;color:var(--ink);}
  .card{background:#fff;border:1px solid var(--line);border-radius:14px;padding:38px 36px;width:min(92vw,400px);box-shadow:0 8px 30px rgba(0,0,0,.06);text-align:center;}
  .logo{font-size:22px;font-weight:700;margin-bottom:6px;}
  .logo .dot{color:var(--brand);}
  .sub{font-size:13px;color:var(--muted);margin-bottom:26px;}
  input[type=password]{width:100%;padding:11px 14px;border:1px solid var(--line);border-radius:8px;font-size:15px;outline:none;}
  input[type=password]:focus{border-color:var(--brand);box-shadow:0 0 0 3px var(--soft);}
  button{width:100%;margin-top:14px;padding:11px;border:none;border-radius:8px;background:var(--brand);color:#fff;font-size:15px;cursor:pointer;}
  button:hover{opacity:.92;}
  .msg{font-size:13px;color:var(--err);margin-top:12px;min-height:18px;}
  .hint{font-size:12px;color:var(--muted);margin-top:18px;}
  .shake{animation:shake .35s;}
  @keyframes shake{0%,100%{transform:translateX(0)}25%{transform:translateX(-6px)}75%{transform:translateX(6px)}}
</style>
</head>
<body>
<div class="card">
  <div class="logo">研发助手<span class="dot">.</span></div>
  <div class="sub">医疗器械设计开发导航 · 内容已加密保护</div>
  <form id="f" autocomplete="off">
    <input type="password" id="pw" placeholder="请输入访问密码" autofocus>
    <button id="btn" type="submit">解密并进入</button>
  </form>
  <div class="msg" id="msg"></div>
  <div class="hint">本页内容经 AES-256 加密，密码验证后方可查看</div>
</div>
<script>
var PAYLOAD="__PAYLOAD__";
var SALT_LEN=16, IV_LEN=16, ITERS=150000;
var msg=document.getElementById('msg');
function b2u8(b){return new Uint8Array(b);}
function b64u8(s){var b=atob(s);var u=new Uint8Array(b.length);for(var i=0;i<b.length;i++)u[i]=b.charCodeAt(i);return u;}
function go(pw,remember){
  try{
    var raw=b64u8(PAYLOAD);
    var salt=raw.slice(0,SALT_LEN), iv=raw.slice(SALT_LEN,SALT_LEN+IV_LEN), ct=raw.slice(SALT_LEN+IV_LEN);
    var enc=new TextEncoder();
    crypto.subtle.importKey('raw',enc.encode(pw),'PBKDF2',false,['deriveKey'])
      .then(function(km){return crypto.subtle.deriveKey({name:'PBKDF2',salt:salt,iterations:ITERS,hash:'SHA-256'},km,{name:'AES-CBC',length:256},false,['decrypt']);})
      .then(function(key){return crypto.subtle.decrypt({name:'AES-CBC',iv:iv},key,ct);})
      .then(function(plain){
        var html=new TextDecoder().decode(plain);
        if(remember){try{sessionStorage.setItem('_gate_pw',pw);}catch(e){}}
        document.open();document.write(html);document.close();
      })
      .catch(function(){fail();});
  }catch(e){fail();}
}
function fail(){
  msg.textContent='密码错误，请重试';
  document.getElementById('pw').classList.remove('shake');
  void document.getElementById('pw').offsetWidth;
  document.getElementById('pw').classList.add('shake');
  document.getElementById('pw').select();
}
document.getElementById('f').addEventListener('submit',function(ev){
  ev.preventDefault();
  msg.textContent='';
  var pw=document.getElementById('pw').value;
  if(pw){go(pw,true);}
});
(function(){
  var saved=null;
  try{saved=sessionStorage.getItem('_gate_pw');}catch(e){}
  if(saved){go(saved,true);}
})();
</script>
</body>
</html>`;

fs.writeFileSync(outPath, page.replace('__PAYLOAD__', payload), 'utf8');
console.log('OK 已生成加密页:', outPath, '| 载荷大小:', Math.round(payload.length/1024), 'KB');
