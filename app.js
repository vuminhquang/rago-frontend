"use strict";
(() => {
  const previewParam = new URLSearchParams(location.search).get("preview");
  const preview = previewParam === "1" || (location.protocol === "file:" && previewParam !== "0");
  const app = document.getElementById("app");
  const key = "rago-static-folder-drafts-v1";
  const icon = (id,extra="") => `<svg class="icon ${extra}" aria-hidden="true"><use href="#i-${id}"></use></svg>`;
  const esc = v => String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const nf = n => new Intl.NumberFormat("en-US").format(n);
  const routes = {overview:"Overview",devices:"Devices",online:"Remote Devices","approve-device":"Approve Device",folders:"Folders","add-device":"Add your Device",search:"Local Search",connections:"MCP Connections",activity:"Activity","semantic-search":"Semantic Search",help:"Help"};
  const notificationsEnabled = false;
  const mcpMonitoringNotice = "MCP connection monitoring will be available in a future release.";
  const navMain = [["overview","home"],["connections","link"],["semantic-search","layers"]];
  const navDevices = [["devices","monitor"],["folders","folder"],["add-device","plus"]];
  const href = name => "#/" + name;
  const demoIndexing = preview && new URLSearchParams(location.search).get("indexing") !== "idle";
  const demoDevice = {id:"workstation-01",name:"Workstation-01",platform:"macOS",agent:"RAGO Agent"};
  const demoDevices = preview?[demoDevice]:[];
  const demoFolders = [
    {name:"rago-knows-best",path:"/Users/rago/Projects/rago-knows-best",deviceId:demoDevice.id,state:"indexed",count:642318,indexed:"Today, 09:12"},
    {name:"dev-speaknow",path:"/Users/rago/Projects/dev-speaknow",deviceId:demoDevice.id,state:demoIndexing?"indexing":"indexed",count:352418,indexed:demoIndexing?"In progress":"Today, 09:14",percent:demoIndexing?68:100},
    {name:"company-notes",path:"/Users/rago/Knowledge/company-notes",deviceId:demoDevice.id,state:"indexed",count:124982,indexed:"Today, 08:56"}
  ];
  const demoOverviewFolders = [
    ["rago-knows-best","/Projects/rago-knows-best","642","1.9 GB"],
    ["dev-speaknow","/Projects/dev-speaknow","518","1.2 GB"],
    ["company-notes","/Knowledge/company-notes","124","412 MB"]
  ];
  const demoEvents = [
    ["check","Indexing completed: rago-knows-best","3 min ago"],
    ["layers","Indexing started: dev-speaknow (42,318 files)","18 min ago"],
    ["link","MCP connection: Claude (active)","48 min ago"],
    ["link","MCP connection: ChatGPT (active)","50 min ago"],
    ["monitor","Device connected: Workstation-01","Today, 09:14"]
  ];
  let overlay=null, popup=null, rowMenu=-1, drawer=false, pendingPath="";
  let devicesExpanded=true,setupStep=1,setupMode="local";
  let localSession=null, heartbeatTimer=0, searchResults=null, searchQuery="",activeOperation=false, pendingGrant=null;
  let remoteDevices=null, remoteSignedOut=false, remoteBusy=false, remoteError="", remoteCredential=null;
  let accountSignedIn=false,accountCheck=0,semanticSelection=null,semanticTimer=0;
  let approvalDetails=null,approvalBusy=false,approvalError="",approvalDone="",approvalNeedsLogin=false,approvalEpoch=0;
  const onlineEndpoint="/api/online/device";
  const localEndpoint="http://127.0.0.1:47743";
  let toastTimer=0;
  const drafts=()=>{
    try {const a=JSON.parse(sessionStorage.getItem(key)||"[]");return Array.isArray(a)?a.filter(x=>typeof x==="string"&&x.length<=1024).slice(0,16):[]}
    catch{return []}
  };
  const saveDrafts=a=>{try{sessionStorage.setItem(key,JSON.stringify(a));return true}catch{return false}};
  function route() {
    const raw=decodeURIComponent(location.hash.replace(/^#\//,"")).split("?")[0]||"overview";
    return raw==="settings"?"semantic-search":Object.hasOwn(routes,raw)?raw:"not-found";
  }
  function sidebar(page) {
    const navLink=([name,ic],child=false)=>`<a href="${href(name)}" class="nav-link${child?" nav-child-link":""}${page===name?" active":""}" ${page===name?'aria-current="page"':""}>${icon(ic)}<span>${routes[name]}</span></a>`;
    const inGroup=navDevices.some(([name])=>name===page);
    const group=`<div class="nav-device-group"><button type="button" class="nav-link nav-group-toggle${inGroup?" group-current":""}" data-do="toggle-devices-group" aria-expanded="${devicesExpanded}" aria-controls="devices-subnav">${icon("layers")}<span>Devices &amp; Folders</span>${icon("chevron-down","nav-group-chevron")}</button><div id="devices-subnav" class="nav-subgroup" ${devicesExpanded?"":"hidden"}>${navDevices.map(item=>navLink(item,true)).join("")}</div></div>`;
    const items=[navLink(navMain[0]),group,...(localSession&&!preview?[navLink(["search","search"])]:[]),...navMain.slice(1).map(item=>navLink(item))];
    return `<aside class="sidebar sidebar-${page==="overview"?"overview":"folders"}" id="sidebar" aria-label="Main navigation">
      <div class="brand">
        <span class="brand-logo" aria-hidden="true">
          <img class="brand-asset" src="./assets/rago-stack-logo.webp" alt="" width="52" height="52">
        </span>
        <span class="brand-name"><strong>RAGO</strong><span>Knows Best</span></span>
      </div>
      <nav class="nav" aria-label="RAGO navigation">${items.join("")}<div class="help-nav-divider"></div>${navLink(["help","help"])}</nav>
      <div class="sidebar-bottom">
        <div class="agent-card ${preview||localSession?"is-sample":""}">
          <i class="agent-dot" aria-hidden="true"></i>
          <span><span class="agent-status">${preview?"Agent Online":localSession?"Local Agent Connected":"Agent Not Connected"}</span>
          <span class="agent-sub">${preview?"Sample device • preview":localSession?"This computer":"Requires paired RAGO Agent"}</span></span>
        </div>
        <div class="sidebar-version">RAGO v${releaseVersion}</div>
      </div>
    </aside>`;
  }
  function topbar(page) {
    const crumb=page==="help"?`<div class="top-title">Help Center</div>`:["online","add-device","approve-device"].includes(page)?`<h1 class="top-title">${routes[page]}</h1>`:`<div class="top-title">${routes[page]??"Page not found"}</div>`;
    const avatar=icon("user");
    return `<header class="topbar">
      <div class="topbar-left"><button class="mobile-trigger" data-do="drawer" aria-label="Toggle navigation">${icon("menu")}</button>${crumb}</div>
      <div class="top-actions">
        ${preview?'<span class="preview-indicator" title="Illustrative data, no backend connection">DESIGN PREVIEW</span>':localSession?'<span class="preview-indicator" title="Authenticated connection to this computer">LOCAL SESSION</span>':""}
        <button class="round-icon" data-do="help-pop" title="Help" aria-label="Help">${icon("help")}</button>
        ${notificationsEnabled?`<button class="round-icon" data-do="notifications-pop" title="Notifications" aria-label="Notifications">${icon("bell")}</button>`:""}
        <span class="account-divider"></span>
        <button class="account-button" data-do="account-pop" aria-label="Account menu" aria-haspopup="menu">
          <span class="avatar">${avatar}</span>
          <span class="account-info"><strong>${accountSignedIn?"My Account":"RAGO Workspace"}</strong><small id="account-status"${accountSignedIn?"":" hidden"}>Signed in</small></span>
          ${icon("chevron-down","down")}
        </button>
      </div>
      ${renderPopup()}
    </header>`;
  }
  function renderPopup() {
    if(popup==="help") return `<div class="popover" role="dialog" aria-label="Help">
      <h3>Need a hand?</h3><p>Learn how to set up RAGO, connect your AI and fix common problems.</p><a href="#/help">Open Help Center</a></div>`;
    if(notificationsEnabled&&popup==="notifications") return `<div class="popover" role="dialog" aria-label="Notifications">
      <h3>Notifications</h3><p>${preview?"Activity shown in this preview is illustrative.":"No live notifications. Backend integration is not configured."}</p><a href="#/activity">View activity</a></div>`;
    if(popup==="account") return `<div class="popover" role="menu" aria-label="Account options">
      <h3>${accountSignedIn?"My Account":"RAGO Workspace"}</h3><p>${accountSignedIn?"Signed in through Siglet. Local mode remains independent of your account.":"Local mode needs no account. Use Remote Devices to manage your optional Siglet connection."}</p>
      <a role="menuitem" href="#/online">Remote Devices</a>
      <a role="menuitem" href="#/semantic-search">Semantic Search</a>
      ${accountSignedIn&&!preview&&location.origin==="https://rago.siglet.app"?`<button type="button" role="menuitem" class="small-action" data-do="remote-logout"${remoteBusy?" disabled":""}>${icon("logout","small")} Sign out of RAGO</button>`:""}</div>`;
    return "";
  }
  function hero() {
    return `<section class="hero" aria-label="RAGO knowledge search">
      <svg class="hero-waves" aria-hidden="true" viewBox="0 0 1350 235" preserveAspectRatio="none">
        <defs>
          <linearGradient id="waveLight" x1="0" y1="1" x2="1" y2="0">
            <stop offset="0" stop-color="#3523b0" stop-opacity="0"/>
            <stop offset=".43" stop-color="#8368ff" stop-opacity=".55"/>
            <stop offset=".78" stop-color="#cda5ff" stop-opacity=".9"/>
            <stop offset="1" stop-color="#9d65ff" stop-opacity=".7"/>
          </linearGradient>
          <linearGradient id="waveDeep" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stop-color="#8e58fa" stop-opacity="0"/>
            <stop offset=".58" stop-color="#2d3fea" stop-opacity=".55"/>
            <stop offset="1" stop-color="#ab32d9" stop-opacity=".85"/>
          </linearGradient>
        </defs>
        <path d="M410 280 Q660 265 766 186 T1127 113 T1410 21 L1410 280Z" fill="url(#waveLight)" opacity=".55"/>
        <path d="M520 275 Q730 227 851 176 T1192 91 T1415 50" fill="none" stroke="#c1a2ff" stroke-width="1.7" opacity=".75"/>
        <path d="M588 271 Q773 219 875 147 T1230 119 T1412 38" fill="none" stroke="#9b8cf7" stroke-width="1.1" opacity=".6"/>
        <path d="M751 266 Q922 195 1055 125 T1409 63 L1409 266Z" fill="url(#waveDeep)" opacity=".63"/>
      </svg>
      <div class="hero-copy">
        <h1>Turn your local knowledge<br>into context for ChatGPT and Claude.</h1>
        <p>RAGO indexes your own documents and code with BM25, ripgrep, and<br class="wide-only"> FractalRAG, then serves them to ChatGPT and Claude via the MCP protocol.</p>
        <div class="hero-actions">
          <button class="button white" data-do="how">${icon("play","small")} See How It Works</button>
          <button class="button outline" data-do="docs">${icon("external","small")} View Documentation</button>
        </div>
      </div>
      <div class="hero-docs" aria-hidden="true">
        <img class="hero-art" src="./assets/floating_rag_document_cards.webp" width="400" height="289" alt="">
      </div>
      <div class="hero-citation">
        ${icon("file")}
        <div><strong>Citations with Document Location</strong>
          <span>e.g., file, section, and line range<br>(or chunk reference)</span></div>
        <button data-do="citations" title="Source citations" aria-label="About citations">${icon("external")}</button>
      </div>
    </section>`;
  }
  function stat(ic,label,value,sub,good=false) {
    return `<div class="panel stat-card${good?" retrieval-card":""}">
      <div class="stat-icon"><img src="./assets/${({monitor:"stat-devices",layers:"stat-repositories",database:"stat-content",zap:"stat-retrieval"})[ic]}.webp" alt="" width="54" height="54"></div><div class="stat-info">
        <strong class="stat-label">${esc(label)}</strong>
        <div class="stat-value">${good&&preview?icon("check"):""}${esc(value)}</div>
        <span class="stat-sub">${esc(sub)}</span>
      </div></div>`;
  }
  const panelHeading = (ic,label,to,action) => `<div class="panel-heading">
    <h2>${icon(ic)}${label}</h2>
    <button class="text-link" data-do="${to}">${action} ${icon("arrow-right","small")}</button>
  </div>`;
  function overview() {
    return `<main class="page-content overview-content" id="main-content">
      ${hero()}
      <section class="stats-grid" aria-label="Overview metrics">
        ${stat("monitor","Devices",preview||localSession?"1":"0",preview?"1 online":localSession?"1 local connected":"No paired devices")}
        ${stat("layers","Folders",preview?"3":"0",preview?"1,248 files":"No indexed files")}
        ${stat("database","Indexed Content",preview?"4.6 GB":"0 B",preview?"3 folders":"Not yet indexed")}
        ${stat("zap","Retrieval Ready",preview?"Online":localSession?.capabilities?.search?"Local":"Offline",preview?"MCP available for ChatGPT and Claude":localSession?.capabilities?.search?"Search authorized folders":"Pair an Agent",preview)}
      </section>
      <section class="overview-panels" aria-label="Indexing and activity">
        <div class="panel index-summary">
          ${panelHeading("layers","Indexing Status","folders","View Folders")}<div class="panel-rule"></div>
          <div class="index-summary-body">
            <div class="index-explanation">
              <div class="ring"><img class="ring-image" src="./assets/${preview?"ring-success-reference.webp":"glossy_hourglass_status_badge.webp"}" width="72" height="72" alt=""></div>
              <div><strong>${preview?(demoIndexing?"Indexing 1 folder":"Up to date"):localSession?(localSession.folders||[]).some(g=>g.indexed)?"Local indexes available":"No indexed folders":"Not connected"}</strong>
                <span>${preview?(demoIndexing?"2 folders are ready.<br>dev-speaknow is indexing.":"All folders are indexed<br>and ready for retrieval."):localSession?`${(localSession.folders||[]).filter(g=>g.indexed).length} local indexes ready.<br>${(localSession.folders||[]).length} authorized folders.`:"No verified local index yet.<br>Pair an Agent to begin."}</span></div>
            </div>
            <div class="engine-stack">
              ${["BM25 (Lexical Search)","ripgrep (Content Search)","FractalRAG (Hierarchical RAG)"].map(x=>`
                <div class="engine-row">
                  <span class="mini-check"><img src="./assets/${preview?"ready_status_badge_icon.webp":"lavender_hourglass_unavailable_badge.webp"}" width="20" height="20" alt=""></span>
                  <strong>${x}</strong><span class="mini-ready" ${preview?"":'style="background:#eceef3;color:#5b647e"'}>${preview?"Ready":"Unavailable"}</span>
                </div>`).join("")}
            </div>
          </div>
        </div>
        <div class="panel activity-panel">
          ${panelHeading("clock","Recent Activity","activity","View All")}<div class="panel-rule"></div>
          ${preview?`<div class="activity-list">${demoEvents.map(([ic,label,time])=>`
            <div class="activity-item">${icon(ic,ic==="check"||ic==="monitor"?"activity-green":"")}
              <span>${esc(label)}</span><small>${esc(time)}</small></div>`).join("")}</div>`:
            `<div class="empty-state" style="padding:21px 12px;">${icon("activity")}<strong>No activity yet</strong><p>${localSession?"No local indexing activity is available.":"Verified activity will appear after device pairing."}</p></div>`}
        </div>
      </section>
      <section class="overview-bottom" aria-label="Folders and MCP hosts">
        <div class="panel repos-panel">
          ${panelHeading("folder","Folders","folders","Manage")}
          <table class="repos-table">
            <thead><tr><th>Name</th><th>Location</th><th>Files</th><th>Size</th><th>Status</th></tr></thead>
            <tbody>${preview?demoOverviewFolders.map(([name,path,files,size])=>`<tr>
              <td><img class="repo-folder-img" src="./assets/folder-yellow.webp" width="24" height="23" alt=""><strong class="repo-name">${esc(name)}</strong><small class="overview-folder-owner">Device: ${esc(demoDevice.name)}</small></td>
              <td class="repo-path">${esc(path)}</td><td>${files}</td><td>${size}</td>
              <td><span class="status-pill ${demoIndexing&&name==="dev-speaknow"?"pending":"good"}">${icon(demoIndexing&&name==="dev-speaknow"?"refresh":"check","small")}${demoIndexing&&name==="dev-speaknow"?"Indexing":"Indexed"}</span></td></tr>`).join(""):
              `${localSession?.folders?.length?localSession.folders.map(g=>`<tr><td><strong>${esc(g.name)}</strong></td><td class="repo-path">${esc(g.path)}</td><td>${g.documents||0}</td><td>—</td><td>${g.indexed?"Indexed":"Not indexed"}</td></tr>`).join(""):`<tr><td colspan="5" style="text-align:center;padding:33px 12px;color:#676b86;">No authorized folders. Choose a folder in Folders.</td></tr>`}</tbody>`}</tbody>
          </table>
        </div>
        <div class="panel mcp-panel">
          ${panelHeading("link","MCP Connections","connections","Configure")}<div class="panel-rule"></div>
          <div class="mcp-list">
            ${preview?["ChatGPT","Claude"].map(host=>`<div class="mcp-item">
              <span class="mcp-brand ${host==="ChatGPT"?"chatgpt":"claude"}" aria-hidden="true"><img src="./assets/${host==="ChatGPT"?"mcp-chatgpt.webp":"mcp-claude.webp"}" width="39" height="39" alt=""></span>
              <strong>${host}</strong><span class="status-pill ${preview?"good":"offline"}">
                ${icon(preview?"check":"hourglass","small")}${preview?"Connected":"Not connected"}</span>
              <button class="more-button" data-do="connections" aria-label="${host} connection details">${icon("ellipsis")}</button>
            </div>`).join(""):`<div class="empty-state" style="padding:21px 12px;">${icon("link")}<strong>Connection monitoring</strong><p>${mcpMonitoringNotice}</p></div>`}
          </div>
        </div>
      </section>
    </main>`;
  }
  function folderRow(item,index) {
    const running=item.state==="indexing", draft=item.state==="draft", pending=item.state==="pending";
    const owner=[...demoDevices,...(localSession?[localSession.device]:[])].find(device=>device.id===item.deviceId);
    return `<div class="folder-table-row${running?" in-progress":""}" data-folder="${esc(item.name)}" data-device="${esc(item.deviceId||"")}">
      <div class="folder-path-cell"><span class="small-folder-icon"><img src="./assets/folder-yellow.webp" width="27" height="27" alt=""></span>
        <span class="folder-path-text"><strong title="${esc(item.path)}">${esc(item.path)}</strong>
          <small class="folder-owner">${icon("monitor","small")} Device: ${owner?`<a href="#/devices" title="View ${esc(owner.name)} in Devices">${esc(owner.name)}</a>`:`<span>Unassigned</span>`}</small></span></div>
      <div class="folder-status"><span class="status-pill ${running||pending?"pending":draft?"offline":"good"}">
        ${icon(running?"refresh":draft||pending?"hourglass":"check","small")}${running?"Indexing":draft?"Draft":pending?"Not indexed":"Indexed"}</span></div>
      <div class="folder-docs">${draft||pending?"—":nf(item.count)}</div>
      <div class="engine-chips">${draft||pending?"—":["BM25","ripgrep","FractalRAG"].map(e=>`<span class="engine-chip">${e}</span>`).join("")}</div>
      <div class="last-indexed">${draft?"Not validated":esc(item.indexed)}</div>
      <button class="more-button" data-do="row-menu" data-index="${index}" aria-haspopup="menu" aria-label="Options for ${esc(item.name)}">${icon("ellipsis")}</button>

      ${rowMenu===index?`<div class="row-action-menu" role="menu">
        <button data-do="view-folder" data-index="${index}" role="menuitem">View details</button>
        <button data-do="${draft?"remove-draft":localSession?"index-local-grant":"reindex"}" data-index="${index}" role="menuitem">${draft?"Remove draft":localSession?"Index / Reindex":"Reindex (requires Agent)"}</button>
        ${localSession&&item.id?`<button data-do="revoke-grant" data-grant-id="${esc(item.id)}" role="menuitem">Revoke folder permission</button>`:""}
      </div>`:""}
    </div>`;
  }
  function folders() {
    const requestedDevice=new URLSearchParams(location.hash.split("?")[1]||"").get("device");
    const device=preview?demoDevices.find(item=>item.id===requestedDevice):localSession?.device.id===requestedDevice?localSession.device:null;
    const liveFolders=!preview&&localSession?(localSession.folders||[]).map(g=>({
      id:g.id, name:g.name, path:g.path, deviceId:localSession.device.id,
      state:g.indexed?"indexed":"pending",count:g.documents||0,
      indexed:g.indexed?(g.indexed_at?new Date(g.indexed_at*1000).toLocaleString():"Indexed"):"Not indexed",
      available:g.available
    })):[];
    const list=[...(preview?demoFolders.filter(item=>!device||item.deviceId===device.id):liveFolders),...(!device&&!localSession?drafts().map(path=>({
      name:path.split(/[\\/]/).filter(Boolean).pop()||"Folder draft",
      path,state:"draft",count:0,indexed:"Not validated"
    })):[])];
    const active=list.find(item=>item.state==="indexing");
    return `<main class="page-content folders-content" id="main-content">
      <div class="folders-columns">
        <div class="folders-left">
          <section class="panel add-folder-card" aria-label="Add folder path">
            <span class="form-folder-icon" aria-hidden="true">${icon("folder")}${icon("plus","small")}</span>
            ${localSession&&!preview?`<div class="add-folder-row" style="align-items:center;gap:12px;flex-wrap:wrap;">
              <button class="button primary" data-do="choose-local-folder" ${activeOperation?"disabled":""}>${icon("folder","small")} Choose an authorized folder</button>
              <span style="font-size:12px;color:#565b77;">The native Rust folder picker asks you directly. No browser path grants access.</span></div>`:`<form id="folder-form">
              <label class="field-label" for="folder-path">Folder Path (absolute)
                <span title="Browser-only draft, not access permission">${icon("info","small")}</span>
              </label>
              <div class="add-folder-row">
                <div class="path-input-wrap">${icon("folder")}
                  <input id="folder-path" name="path" type="text" maxlength="1024" required
                    spellcheck="false" autocomplete="off" placeholder="e.g. D:\\Documents\\Knowledge"
                    aria-describedby="folder-help">
                </div>
                <button class="button primary" type="submit">${icon("plus")} Add Folder</button>
              </div>
              <span class="sr-only" id="folder-help">Absolute Windows, network or POSIX directory. The preview stores drafts only and does not grant access.</span>
              <div id="folder-error" class="field-error" hidden></div>
            </form>`}
          </section>
          ${device?`<div class="folder-device-filter">${icon("monitor","small")} Showing folders on <strong>${esc(device.name)}</strong><span>${preview?"Sample device • preview":"Local development session"}</span><a href="#/folders">All devices ${icon("close","small")}</a></div>`:""}
          <div class="section-title-row">
            <h2>${device?"Device Folders":"All Folders"}</h2><span class="sr-only">${list.length} folders in this view</span>
            <div class="folders-table-actions"><button class="text-link" data-do="reindex">${icon("refresh","small")} Refresh</button>
</div>
          </div>
          <section class="panel folder-table-panel" aria-label="Folders list">
            <div class="folder-table-head"><div>Folder / Device</div><div>Status</div><div>Documents</div><div>Engines</div><div>Last Indexed</div><div></div></div>
            ${list.length?list.map(folderRow).join(""):`<div class="empty-state">${icon("folder")}
              <strong>No folders</strong>
              <p>${localSession?"Use Choose an authorized folder above to open the native folder picker.":"Add a browser-only folder draft above. A paired RAGO Agent is required to authorize and index its contents."}</p></div>`}
          </section>
          ${active?`<section class="panel indexing-progress-panel" aria-label="Illustrative indexing progress for ${esc(active.name)}">
            <div class="panel-heading"><h2>${icon("layers")}Indexing ${esc(active.name)}</h2>
              <button class="text-link" data-do="progress-detail">View Details ${icon("arrow-right","small")}</button></div>
            <div class="panel-rule"></div>
            <div class="progress-head">
              <span class="progress-icon"><img src="./assets/folder-yellow.webp" width="40" height="40" alt=""></span>
              <div class="progress-heading"><strong>${esc(active.path)}</strong><span>Indexing documents …</span></div>
              <strong class="progress-percent">${active.percent}%</strong>
              <div class="progress-metrics">
                <div class="progress-metric">${icon("file")}<div><strong>${nf(active.count)}</strong><span>Documents</span></div></div>
                <div class="progress-metric">${icon("database")}<div><strong>814 MB</strong><span>Processed</span></div></div>
                <div class="progress-metric">${icon("clock")}<div><strong>~3 min</strong><span>Remaining</span></div></div>
              </div>
            </div>
            <div class="progress-track"><div class="progress-fill" style="width:${active.percent}%"></div></div>
          </section>`:""}
        </div>
        <div class="folders-right">
          <aside class="panel how-card" aria-label="How it works">
            <h2>${icon("play")} How It Works</h2>
            <div class="steps">
              <div class="step"><span class="step-index">1</span><div class="step-copy"><strong>Add a folder</strong><p>Choose an authorized local folder path.</p></div></div>
              <div class="step"><span class="step-index">2</span><div class="step-copy"><strong>Index that folder</strong>
                <p>The RAGO Agent scans and builds indexes using BM25, ripgrep and FractalRAG.</p>
              </div></div>
              <div class="step"><span class="step-index">3</span><div class="step-copy"><strong>Keep it up to date</strong>
                <p>Changes are detected and automatically re-indexed after authorization.</p>
              </div></div>
            </div>
          </aside>
          <aside class="panel about-card" aria-label="About retrieval">
            <h2>${icon("layers")} About Retrieval</h2>
            <p class="about-intro">RAGO combines three complementary retrieval engines to deliver comprehensive, high-quality results for your local knowledge.</p>
            <div class="about-lines">
              <div class="about-line">${icon("database")}<span><strong>BM25</strong><small>Lexical search for fast, relevant matching based on term statistics.</small></span></div>
              <div class="about-line">${icon("search")}<span><strong>ripgrep</strong><small>High-performance content search across large code and text folders.</small></span></div>
              <div class="about-line">${icon("layers")}<span><strong>FractalRAG</strong><small>Hierarchical retrieval for multi-level, context-aware understanding of your documents.</small></span></div>
            </div>
          </aside>
        </div>
      </div>
    </main>`;
  }

  function searchPage() {
    if(!localSession||preview)return placeholder("search");
    const results=searchResults?.results||[];
    return `<main id="main-content" class="page-content placeholder-page">
      <div class="placeholder-head"><span class="stat-icon">${icon("search")}</span>
        <div><h1>Local Search</h1><p>Search only your authorized, locally indexed folders.</p></div>
      </div>
      <section class="panel placeholder-card">
        <h2>${icon("search","small")} Search local knowledge</h2>
        <form id="local-search-form" style="display:grid;gap:12px;margin:16px 0;">
          <label for="local-search-input" class="field-label">What would you like to find?</label>
          <div class="add-folder-row"><div class="path-input-wrap">${icon("search","small")}
            <input id="local-search-input" type="search" maxlength="512" required
              placeholder="Find information in approved folders…" value="${esc(searchQuery)}"></div>
            <button class="button primary" type="submit" ${activeOperation?"disabled":""}>${icon("search","small")} Search</button>
          </div>
        </form>
        ${searchResults?`<p style="margin:8px 0;color:#636681;">${results.length} matching documents • ${esc((searchResults.engines||[]).join(", "))}</p>
          <div style="display:grid;gap:12px;">${results.length?results.map(hit=>`
            <article class="panel" style="padding:16px;border:1px solid #dddaf0;border-radius:12px;">
              <strong style="display:block;overflow-wrap:anywhere;">${esc(hit.path)}</strong>
              <small>${esc(hit.engine)} • Source grant ${esc(String(hit.grant_id).slice(0,8))}</small>
              <p style="white-space:pre-wrap;overflow-wrap:anywhere;margin-top:10px;">${esc(hit.snippet)}</p>
            </article>`).join(""):`<div class="empty-state">${icon("search")}<strong>No matches found</strong><p>Try another query or index an authorized folder.</p></div>`}</div>`:
          `<p>Search runs locally. No files or indexes are uploaded to RAGO cloud services.</p>`}
      </section>
    </main>`;
  }
  function mcpPage() {
    if(!localSession||preview)return placeholder("connections");
    const enabled=!!localSession.capabilities?.mcp;
    const conf=JSON.stringify({mcpServers:{"rago-local":{
      command:localSession.mcp_command||"rago",
      args:["--mcp-stdio"]
    }}},null,2);
    return `<main id="main-content" class="page-content placeholder-page">
      <div class="placeholder-head"><span class="stat-icon">${icon("link")}</span>
        <div><h1>Local MCP</h1><p>Allow a local harness such as Antigravity to search authorized folders.</p></div>
      </div>
      <section class="panel placeholder-card">
        <h2>${icon("shield-check","small")} Local MCP access</h2>
        <p>Local HTTP MCP is available at http://127.0.0.1:47743/mcp with the local MCP bearer printed by RAGO. For clients that launch their own MCP process, use the stdio configuration below. No relay or Siglet login is required.</p>
        <p><strong>Status:</strong> <span class="status-pill ${enabled?"good":"offline"}">${enabled?"Enabled":"Disabled"}</span></p>
        <p><strong>Device:</strong> ${esc(localSession.device?.name||"Unknown device")} • LLM chooses among these scoped MCP tools:</p>
        <ul style="margin:0 0 12px 22px;line-height:1.8;">
          <li><code>rago_search_bm25</code> — ranked lexical retrieval</li>
          <li><code>rago_search_fractal</code> — offline FractalRAG retrieval</li>
          <li><code>rago_search_rg</code> — literal/regex search</li>
          <li><code>rago_list_folders</code> / <code>rago_reindex</code> — existing grants only</li>
        </ul>
        <p style="font-size:12px;">Search tools require <code>device_name</code> + an absolute <code>path</code> under a human-approved grant. Neither parameter grants access.</p>
        <div style="display:flex;gap:10px;flex-wrap:wrap;margin:12px 0;">
          <button class="button ${enabled?"secondary":"primary"}" data-do="mcp-toggle" ${activeOperation?"disabled":""}>
            ${enabled?"Disable local MCP":"Enable local MCP"}</button>
        </div>
        <p style="margin-top:15px;">Google Antigravity → MCP Servers → Manage → View raw config; add this server to mcp_config.json, then refresh MCP servers:</p>
        <pre id="mcp-config" style="white-space:pre-wrap;overflow-wrap:anywhere;padding:14px;border:1px solid #dddaf0;border-radius:10px;background:#f7f6fd;">${esc(conf)}</pre>
        <button class="button secondary" data-do="mcp-copy">${icon("copy","small")} Copy MCP config</button>
        <p style="font-size:12px;margin-top:12px;">Antigravity launches the same native Rust MCP process. Host requests cannot create folder permissions. Disabling MCP prevents subsequent MCP tool calls.</p>
        <div class="notice">${icon("info","small")} ${mcpMonitoringNotice}</div>
      </section>
    </main>`;
  }
  function semanticPage(){
    const labels={not_installed:"Not enabled",disabled:"Disabled",preparing:"Preparing",downloading:"Downloading",verifying:"Verifying",verified:"Verifying",indexing:"Indexing",ready:"Ready",needs_index:"Needs indexing",failed:"Action required",cancelled:"Cancelled",complete:"Finishing"};
    const local=localSession?.device;
    const rows=preview?[
      {id:"sample-ready",name:"Workstation",kind:"Local device",connected:true,sem:{status:"ready",enabled:true,ready_folders:2,indexed_folders:2}},
      {id:"sample-download",name:"Office laptop",kind:"Remote device",connected:true,sem:{status:"downloading",active:true,progress:{phase:"downloading",bytes:105000000}}},
      {id:"sample-disabled",name:"Home computer",kind:"Remote device",connected:true,sem:{status:"not_installed"}}
    ]:[
      ...(local?[{id:"local:"+local.id,name:local.name,kind:"Local device",connected:true,sem:localSession.semantic,local:true}]:[]),
      ...(remoteDevices||[]).filter(d=>d.device_id!==local?.id).map(d=>({id:"remote:"+d.device_id,name:d.device_name||"Unnamed device",kind:"Remote device",connected:d.connected,sem:d.connected?d.semantic:null,problem:d.semanticProblem}))
    ];
    if(!semanticSelection&&!preview&&rows.length===1&&rows[0].connected)semanticSelection=rows[0].id;
    const selected=rows.find(d=>d.id===semanticSelection)||(!semanticSelection&&preview?rows[1]:null);
    const detail=d=>{
      const sem=d.sem,phase=sem?.status||"unknown",total=Number(sem?.bytes)||218727651;
      const bytes=Math.max(0,Math.min(total,Number(sem?.progress?.bytes)||0));
      const percent=Math.floor(bytes*100/total),mb=n=>(n/1000000).toFixed(1);
      const active=!!sem?.active,progressPhase=sem?.progress?.phase;
      const terms='<a href="https://ai.google.dev/gemma/terms" target="_blank" rel="noopener noreferrer">Gemma Terms of Use</a> · <a href="https://ai.google.dev/gemma/prohibited_use_policy" target="_blank" rel="noopener noreferrer">Prohibited Use Policy</a>';
      const action=(name,label,style="secondary")=>`<button type="button" class="button ${style}" data-do="${name}" data-id="${esc(d.id)}"${preview||(d.local?activeOperation:remoteBusy)||!d.connected?" disabled":""}>${label}</button>`;
      const downloading=active&&progressPhase==="downloading",indexing=active&&progressPhase==="indexing";
      const step=active?(indexing?1:0):phase==="ready"?2:phase==="needs_index"?1:-1;
      const stages=["Download","Index","Ready"].map((label,i)=>`<li class="${i<step||phase==="ready"?"done":i===step?"current":""}"><span>${i<step||phase==="ready"?icon("check","small"):i+1}</span>${label}</li>`).join("");
      return `<div class="semantic-detail">
        <div class="semantic-detail-heading"><span class="semantic-device-icon">${icon("layers")}</span><div><h3>Semantic Search</h3><p>Search by meaning using a model that runs on this device.</p></div></div>
        ${!sem?`<p class="semantic-message">${d.local?"Update RAGO on this device to use Semantic Search.":!d.connected?"This device is offline. Start RAGO on it to manage Semantic Search.":esc(d.problem||"Checking Semantic Search status…")}</p>`:active?`<div role="status" class="semantic-progress">
          <div class="semantic-progress-copy"><strong>${downloading?"Downloading model ("+mb(total)+" MB)":indexing?"Indexing your folders":esc(labels[progressPhase]||labels[phase]||"Preparing model")}</strong>
          ${downloading?`<div class="semantic-progress-line"><progress max="${total}" value="${bytes}" aria-label="Model download progress"></progress><b>${percent}%</b></div><small>${mb(bytes)} of ${mb(total)} MB downloaded</small>`:indexing?`<div class="semantic-progress-line"><progress max="${Math.max(1,Number(sem.progress?.folders)||1)}" value="${Math.max(0,(Number(sem.progress?.folder)||1)-1)}" aria-label="Semantic indexing progress"></progress></div><small>Folder ${esc(sem.progress?.folder)} of ${esc(sem.progress?.folders)}</small>`:'<div class="semantic-progress-line"><progress aria-label="Preparing semantic search"></progress></div>'}</div>
          ${action("semantic-disable",downloading?"Cancel download":"Cancel")}</div>`:`<div class="semantic-summary">
          ${phase==="failed"?`<p role="alert" class="semantic-message">${esc(sem.progress?.detail||"Preparation failed. Keyword search is still available.")}</p>`:""}
          ${phase==="ready"?`<p><strong>${esc(sem.ready_folders??0)} of ${esc(sem.indexed_folders??0)} indexed folders ready</strong></p>`:`<p>EmbeddingGemma · Model download <strong>${mb(total)} MB</strong></p><p>Internet is needed for the first download. Keyword search remains available.</p><p class="semantic-terms">${terms}</p>`}
          <div class="semantic-actions">${phase==="ready"?action("semantic-disable","Disable"):phase==="needs_index"?action("semantic-enable","Build semantic index","primary")+action("semantic-disable","Disable"):action("semantic-enable",phase==="disabled"?"Enable":phase==="failed"||phase==="cancelled"?"Retry":"Download &amp; Enable","primary")}</div></div>`}
        ${sem?`<ol class="semantic-stages" aria-label="Semantic Search preparation">${stages}</ol>`:""}
      </div>`;
    };
    return `<main class="page-content semantic-content" id="main-content"><p class="semantic-intro">Find relevant information by meaning, not just keywords.</p><section class="panel semantic-panel" aria-labelledby="semantic-device-heading">
      <div class="semantic-toolbar"><h2 id="semantic-device-heading">Your devices</h2>${preview?'<span class="status-pill pending">Design preview</span>':location.origin==="https://rago.siglet.app"&&!remoteSignedOut?`<button class="button secondary small" data-do="remote-refresh"${remoteBusy?" disabled":""}>${icon("refresh","small")} Refresh devices</button>`:""}</div>
      ${rows.length?`<div class="semantic-table-heading"><span>Device</span><span>Semantic Search</span><span></span></div>
        <div class="semantic-list">${rows.map(d=>{
          const opened=selected?.id===d.id,phase=d.sem?.status||"unknown",label=d.sem?labels[phase]||"Unknown":!d.connected?"Offline":d.problem?"Status unavailable":"Checking…";
          const style=phase==="ready"?"good":d.sem?.active?"pending":"offline";
          return `<article class="semantic-device${opened?" is-open":""}"><button type="button" class="semantic-device-row" data-do="semantic-select" data-id="${esc(d.id)}" aria-expanded="${opened}"><span class="semantic-identity"><span class="semantic-device-icon">${icon("monitor")}</span><span><strong>${esc(d.name)}</strong><span class="semantic-device-meta">${esc(d.kind)} · ${d.connected?"Connected":"Offline"}</span></span></span><span class="semantic-state ${style}">${icon(phase==="ready"?"check":d.sem?.active?"activity":"info","small")}${esc(label)}</span><span class="semantic-manage">${opened?"Close":d.connected&&d.sem&&!d.sem.active&&phase!=="ready"?phase==="not_installed"?"Download &amp; Enable":phase==="disabled"?"Enable":phase==="needs_index"?"Build index":"Retry":"Manage"} ${icon("chevron-down","small")}</span></button>${opened?detail(d):""}</article>`;
        }).join("")}</div>`:`<div class="empty-state semantic-empty"><span class="semantic-device-icon">${icon("monitor")}</span><strong>${remoteBusy?"Checking your devices…":"No connected devices"}</strong><p>Connect your computer to manage Semantic Search.</p><button class="button primary" data-do="connect-local">Connect computer</button></div>`}
      ${!preview&&rows.length&&!local?'<div class="semantic-connect"><button class="button secondary" data-do="connect-local">Connect this computer</button></div>':""}
      ${!preview&&location.origin==="https://rago.siglet.app"&&remoteSignedOut?'<div class="semantic-connect"><a href="#/online">Sign in to view your remote devices</a></div>':""}
      ${!preview&&remoteError&&!remoteSignedOut?`<p class="semantic-message" role="alert">${esc(remoteError)}</p>`:""}
      <footer class="semantic-footer">${icon("shield","small")}<span>Files and search queries stay on each device during local processing.</span></footer></section></main>`;
  }
  const other = {
    connections:["link","MCP Connections","Manage ChatGPT and Claude authorizations.","Manage MCP access","Connect this computer to configure Local MCP, or manage host access for your remote devices."],
    search:["search","Local Search","Search only approved local folders.","Connect Local Agent","Local search requires a paired on-device Rust Agent."],
    activity:["activity","Activity","Device and host activity.","No verified activity","Activity history is not available yet."],
    help:["help","Help","RAGO setup and security.","Local-first knowledge","RAGO indexes on the device. Authorized AI hosts can receive bounded search evidence."],
    "not-found":["info","Page not found","The requested page does not exist.","This page is unavailable","Use Folders to manage sources and view indexing progress, or return to Overview."]
  };
  const releaseVersion="0.5.3";
  const npmCommand="npx --yes @human-agent/rago";
  const localLaunchCommand=()=>npmCommand;
  const remoteLaunchCommand=()=>npmCommand+" --remote";
  const setupCommand=()=>setupMode==="remote"?remoteLaunchCommand():localLaunchCommand();
  function commandBox(command,action,id="") {
    return `<div class="setup-terminal"><code${id?` id="${id}"`:""}>${esc(command)}</code><button type="button" class="button small" data-do="${action}">${icon("file","small")} Copy command</button></div>`;
  }
  function addDevice() {
    const remote=setupMode==="remote";
    const steps=["Choose connection","Run the Agent",remote?"Approve device":"Connect MCP"];
    return `<main class="page-content setup-content" id="main-content">
      <div class="setup-intro"><p>Connect a RAGO Agent in a few simple steps. Your documents stay on your device.</p></div>
      <ol class="setup-steps" aria-label="Device setup progress">${steps.map((step,i)=>`<li class="${setupStep===i+1?"current":setupStep>i+1?"complete":""}" ${setupStep===i+1?'aria-current="step"':""}><span>${i+1}</span>${step}</li>`).join("")}</ol>
      ${setupStep===1?`<section class="panel setup-panel">
        <h2>How would you like to connect?</h2>
        <div class="setup-choices">
          <div class="setup-choice selected"><span class="setup-choice-icon">${icon("monitor")}</span><div><strong>Local</strong><span class="setup-badge ready">No account needed</span><p>Search and index on this device. Local MCP works without Siglet or relay.<br><b class="setup-url">${localEndpoint}</b></p></div></div>
          <div class="setup-choice"><span class="setup-choice-icon">${icon("link")}</span><div><strong>Remote</strong><a class="setup-badge pending" href="#/online">Register with Siglet</a><p>Use your local RAGO Agent from anywhere through<br><b class="setup-url">https://rago.siglet.app/mcp</b></p></div></div>
        </div>
        <p class="setup-note">Local mode never requires an account. Your files and indexes stay on this device.</p>
        <div class="setup-actions"><button type="button" class="button primary" data-do="setup-next">Continue with Local ${icon("arrow-right","small")}</button><button type="button" class="button secondary" data-do="setup-remote">Continue with Remote</button><a href="#/devices" class="button secondary">Back to Devices</a></div>
      </section>`:setupStep===2?`<section class="panel setup-panel">
        <h2>${remote?"Run the Remote Agent":"Run the local RAGO Agent"}</h2>
        <p>One npm command for every supported platform. RAGO automatically selects the native binary for your operating system and CPU.</p>
        <div class="setup-platforms" aria-label="Supported platforms"><span>Windows x64</span><span>macOS x64 / ARM64</span><span>Linux x64 / ARM64</span></div>
        <ol class="setup-instructions"><li>Install Node.js 20 or later (includes npm and npx).</li><li>Open a terminal on the device and run the command below. No local package path or manual download is needed.</li><li>${remote?"RAGO opens your browser for account-owner approval on the first run. No device ID or credential to copy.":"Type setup in the terminal to authorize and index folders and enable Local MCP. No browser pairing is required."}</li></ol>
        ${commandBox(setupCommand(),"setup-copy","setup-command")}
        <p class="setup-note">${remote?"Remote uses your existing local Folder Grants and indexes. Run Local setup first if no folders are authorized.":"Internet is needed for the first npm download. After installation, Local RAG works offline without an account or relay."}</p>
        <div class="setup-actions"><button type="button" class="button primary" data-do="setup-next">${remote?"I started the Agent":"Continue"} ${icon("arrow-right","small")}</button><button type="button" class="button secondary" data-do="setup-back">Back</button></div>
      </section>`:remote?`<section class="panel setup-panel">
        <h2>Approve your device</h2><p>Approve the device shown on the page opened by the Agent. If needed, sign in with Siglet first. RAGO receives its credential directly and reconnects automatically next time.</p>
        <p class="setup-note">Keep the Agent running for remote searches. Device approval does not grant any folder or MCP host access.</p>
        <div class="setup-actions"><a class="button primary" href="#/online">Manage Remote Devices</a><button class="button secondary" data-do="setup-back">Back</button></div>
      </section>`:`<section class="panel setup-panel">
        <h2>Connect Local MCP</h2><p>Keep RAGO running and connect your MCP client to http://127.0.0.1:47743/mcp using the local MCP bearer from the terminal. For clients requiring stdio, use this launch command instead. Only authorized folders can be searched.</p>
        ${commandBox(npmCommand+" --mcp-stdio","copy-local-mcp","local-mcp-command")}
        <p class="setup-note">No account, remote relay or browser pairing is needed for Local MCP.</p>
        <h2>Optional: Connect Web Portal</h2><p>While RAGO is running in a terminal, optionally connect this browser using its one-time pairing code.</p>
        <div class="setup-actions"><a class="button primary" href="#/devices">Done</a><button class="button secondary" data-do="connect-local">Connect Web Portal</button><button class="button secondary" data-do="setup-back">Back</button></div>
      </section>`}
    </main>`;
  }

  function approvalParams() {
    const params=new URLSearchParams(location.hash.split("?")[1]||"");
    const id=params.get("device_id"),code=params.get("user_code");
    return /^[A-Za-z0-9_-]{22}$/.test(id||"")&&/^[A-Za-z0-9_-]{22}$/.test(code||"")?{client_id:id,user_code:code}:null;
  }
  function approvalPage() {
    const params=approvalParams();
    return `<main class="page-content setup-content" id="main-content">
      <section class="panel setup-panel">
        <h2>Approve this device</h2>
        <p>Only approve a device if you just started RAGO Remote on it.</p>
        ${preview||location.origin!=="https://rago.siglet.app"||!params?'<p role="alert">Open the verification link printed by your RAGO Agent.</p>':approvalDone?`<p role="status">${esc(approvalDone)}</p><a class="button primary" href="#/online">Remote Devices</a>`:approvalNeedsLogin?`<p>Sign in to review the device before approving it.</p><button class="button primary" data-do="approval-signin">Continue with Siglet</button>`:approvalDetails?`<div class="remote-device"><h2>${esc(approvalDetails.device_name)}</h2><p>${esc(approvalDetails.platform)}</p><p>Verification code: <code>${esc(params.user_code)}</code></p><p>Confirm that this code matches your Agent terminal.</p><p>Your RAGO account can manage Semantic Search on this device. Folder access remains under your local control.</p></div><p role="alert">${esc(approvalError)}</p><div class="setup-actions"><button class="button primary" data-do="approval-approve"${approvalBusy?" disabled":""}>Approve device</button><button class="button secondary" data-do="approval-deny"${approvalBusy?" disabled":""}>Deny</button></div>`:`<p role="status">${esc(approvalError||(approvalBusy?"Checking device authorization…":"Review unavailable."))}</p><button class="button secondary" data-do="approval-refresh"${approvalBusy?" disabled":""}>Try again</button>`}
      </section>
    </main>`;
  }
  async function approvalWork(decision) {
    const params=approvalParams();
    if(route()!=="approve-device"||preview||location.origin!=="https://rago.siglet.app"||!params||approvalBusy)return;
    if(decision!==undefined&&!approvalDetails)return;
    const generation=++approvalEpoch;
    approvalBusy=true;approvalError="";approvalNeedsLogin=false;render();
    try{
      const response=await fetch("/api/online/enrollment/"+(decision===undefined?"review":"decision"),{
        method:"POST",credentials:"same-origin",cache:"no-store",
        headers:{"Content-Type":"application/json"},body:JSON.stringify(decision===undefined?params:{...params,approve:decision})
      });
      if(generation!==approvalEpoch||route()!=="approve-device")return;
      if(response.status===401){approvalDetails=null;approvalNeedsLogin=true;showAccountState(false);return;}
      if(!response.ok){approvalDetails=null;approvalError="This authorization is expired, already decided, or unavailable to your account.";return;}
      showAccountState(true);
      if(decision===undefined){
        const details=await response.json();
        if(generation!==approvalEpoch||route()!=="approve-device")return;
        if(typeof details.device_name!=="string"||typeof details.platform!=="string")throw new Error("Invalid response");
        approvalDetails=details;
      }else{
        approvalDetails=null;
        approvalDone=decision?"Device approved. Return to the RAGO terminal; the device will appear after the Agent receives its credential.":"Device authorization denied.";
      }
    }catch{if(generation===approvalEpoch)approvalError="Unable to reach RAGO Online. Try again.";}
    finally{if(generation===approvalEpoch){approvalBusy=false;if(route()==="approve-device")render();}}
  }
  function resetApproval() {
    ++approvalEpoch;approvalBusy=false;approvalDetails=null;approvalError="";approvalDone="";approvalNeedsLogin=false;
  }
  function resumeApprovalAfterLogin() {
    if(route()!=="online"||preview||location.origin!=="https://rago.siglet.app")return false;
    try{
      const saved=JSON.parse(sessionStorage.getItem("rago-pending-approval")||"null");
      sessionStorage.removeItem("rago-pending-approval");
      if(saved&&saved.expires>Date.now()&&/^#\/approve-device\?device_id=[A-Za-z0-9_-]{22}&user_code=[A-Za-z0-9_-]{22}$/.test(saved.hash)){
        location.hash=saved.hash;return true;
      }
    }catch{}
    return false;
  }
  function onlinePage() {
    const disabled=remoteBusy?" disabled":"";
    const credential=remoteCredential;
    const credentialPanel=credential?`<section class="remote-credential" aria-label="New credential">
          <h2>Configure your MCP host</h2>
          <p>For OAuth connectors, enter <code>https://rago.siglet.app/mcp</code> and select this Host Grant when prompted. For static bearer clients, set this credential as the Bearer token.</p>
          <p>Copy this credential now. RAGO only shows it here once.</p>
          <div class="setup-actions"><button class="button primary" data-do="remote-copy">Copy credential</button><button class="button secondary" data-do="remote-dismiss">I’ve saved it</button></div>
        </section>`:"";
    return `<main class="page-content setup-content remote-content" id="main-content">
      <div class="setup-intro remote-intro"><p>Use your RAGO Agent from anywhere through <strong>https://rago.siglet.app/mcp</strong>.</p></div>
      <p role="alert" class="remote-error">${esc(remoteError)}</p>
      ${location.origin!=="https://rago.siglet.app"||preview?'<section class="panel setup-panel"><a href="https://rago.siglet.app/#/online">Open RAGO Remote Devices</a></section>':remoteSignedOut?`<section class="panel setup-panel"><h2>Connect with Siglet</h2><p>Sign in to manage approved devices and access for your MCP host.</p><a class="button primary" href="/login/siglet">Continue with Siglet</a></section>`:remoteDevices===null?`<section class="panel setup-panel"><p role="status">${remoteBusy?"Checking your Siglet session…":"Unable to verify your session."}</p><button class="button secondary" data-do="remote-refresh"${disabled}>Try again</button>${credentialPanel}</section>`:`
      <section class="panel setup-panel remote-panel" aria-labelledby="remote-list-heading">
        <div class="remote-toolbar">
          <div class="remote-heading"><h2 id="remote-list-heading">Your devices</h2><span class="status-pill pending">${remoteDevices.length} ${remoteDevices.length===1?"device":"devices"}</span></div>
          <div class="remote-toolbar-actions">
            <button type="button" class="button secondary" data-do="remote-refresh"${disabled}>${icon("refresh","small")} Refresh status</button>
            <a class="button primary" href="#/add-device?mode=remote">${icon("plus","small")} Add device</a>
          </div>
        </div>
        <div class="remote-list">
          ${remoteBusy?'<p role="status">Working…</p>':""}
          ${credentialPanel}
          ${!remoteBusy&&remoteDevices.length===0?`<div class="empty-state remote-empty"><span class="remote-empty-icon">${icon("monitor")}</span><strong>No remote devices registered</strong><p>Run the Remote Agent on your device, then approve it in your browser.</p></div>`:""}
        ${remoteDevices?.map(device=>`<article class="remote-device">
          <h2>${device.device_name?esc(device.device_name):`Device <code>${esc(device.device_id)}</code>`}</h2>
          ${device.platform?`<p>${esc(device.platform)}</p>`:""}
          <p><strong>${device.connected?"Connected":"Offline"}</strong></p>
          ${device.host_grant?`<p>Host <strong>${esc(device.host_grant.host)}</strong> has access to <code>${esc(device.host_grant.path)}</code> on <strong>${esc(device.host_grant.device_name)}</strong>.</p>
            <button class="button secondary" data-do="remote-revoke-host" data-id="${esc(device.device_id)}"${disabled}>Revoke host access</button>`:'<p>No host access granted.</p>'}
          <form class="remote-grant" data-remote-grant data-id="${esc(device.device_id)}">
            <label>Host name<input name="host" maxlength="128" required placeholder="My MCP client"></label>
            <label>Agent device name<input name="device_name" maxlength="255" required placeholder="WORKSTATION" value="${esc(device.device_name||"")}"></label>
            <label>Absolute folder path<input name="path" maxlength="4096" required placeholder="C:\\Documents"></label>
            <p>Use the exact name and folder path the host will request. Approve the folder in the local Agent first.</p>
            <button class="button primary"${disabled}>${device.host_grant?"Replace host grant":"Grant host access"}</button>
          </form>
          <button class="button secondary" data-do="remote-revoke-device" data-id="${esc(device.device_id)}"${disabled}>Remove device</button>
        </article>`).join("")??""}
        </div>
      </section>
      `}
    </main>`;
  }

  function showAccountState(signedIn) {
    accountSignedIn=signedIn;
    const label=document.querySelector(".account-info strong");
    const status=document.getElementById("account-status");
    if(label)label.textContent=signedIn?"My Account":"RAGO Workspace";
    if(status)status.hidden=!signedIn;
    const menu=popup==="account"?document.querySelector('.popover[aria-label="Account options"]'):null;
    if(menu)menu.outerHTML=renderPopup();
  }

  async function refreshAccount() {
    if(preview||location.origin!=="https://rago.siglet.app"||remoteBusy)return;
    const check=++accountCheck;
    try {
      const response=await fetch("/api/online/session",{credentials:"same-origin",cache:"no-store"});
      const data=response.ok?await response.json():null;
      if(check!==accountCheck)return;
      showAccountState(data?.authenticated===true);
      if(response.status===401){
        remoteSignedOut=true;remoteDevices=null;remoteCredential=null;
        if(["online","semantic-search"].includes(route()))render();
      }
    }catch{
      if(check===accountCheck)showAccountState(false);
    }
  }

  async function onlineRequest(path="", method="GET", data) {
    const response=await fetch(onlineEndpoint+path,{
      method, credentials:"same-origin", cache:"no-store",
      headers:data?{"Content-Type":"application/json"}:undefined,
      body:data?JSON.stringify(data):undefined
    });
    if(response.status===401){
      ++accountCheck;
      showAccountState(false);
      remoteSignedOut=true;
      remoteDevices=null;
      remoteCredential=null;
      throw new Error("Sign in with Siglet to continue.");
    }
    if(!response.ok)throw new Error({
      400:"Check the device ID and host grant fields.",
      403:"The request was denied.",
      404:"This device is unavailable in your Siglet account.",
      409:"Device limit reached. Remove a device before registering another.",
    }[response.status]||"RAGO Online is temporarily unavailable.");
    return response.status===204?null:response.json();
  }

  async function semanticRemoteRequest(id,command){
    const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),12000);
    try{
      const response=await fetch(onlineEndpoint+"/"+encodeURIComponent(id)+"/semantic",{
        method:command?"POST":"GET",credentials:"same-origin",cache:"no-store",
        headers:command?{"Content-Type":"application/json"}:undefined,
        body:command?JSON.stringify(command):undefined,signal:ctrl.signal
      });
      if(response.status===401){
        ++accountCheck;showAccountState(false);remoteSignedOut=true;remoteDevices=null;remoteCredential=null;
      }
      if(!response.ok)throw new Error({
        401:"Sign in with Siglet to continue.",403:"Device authorization changed.",404:"Device is no longer available.",
        409:command?"Device could not complete this action. Refresh before retrying.":"Update RAGO on this device to manage Semantic Search.",
        429:"Device busy. Refresh status shortly.",503:"Device unavailable. Refresh status before retrying."
      }[response.status]||"Semantic Search status unavailable.");
      const data=await response.json();
      if(!data.semantic||typeof data.semantic.status!=="string")throw new Error("Invalid device status.");
      return data;
    }finally{clearTimeout(timer);}
  }
  function semanticRemoteAction(id,enable){
    if(preview||route()!=="semantic-search"||remoteBusy||remoteSignedOut||semanticSelection!==id)return;
    const device=remoteDevices?.find(d=>"remote:"+d.device_id===id&&d.connected&&d.semantic&&d.device_id!==localSession?.device?.id);
    if(!device)return;
    if(enable&&(!window.confirm("Enable Semantic Search on "+device.device_name+"? This accepts the Gemma terms and may download the model on that device.")))return;
    if(enable&&device.semantic.active)return;
    const command=enable?{action:"enable",accept_gemma_terms:true}:{action:"disable"};
    remoteWork(async()=>{try{await semanticRemoteRequest(device.device_id,command);}catch(error){toast(error.message);}});
  }

  async function remoteWork(task,quiet=false) {
    if(remoteBusy||preview||location.origin!=="https://rago.siglet.app"||(task&&remoteDevices===null))return;
    remoteBusy=true;
    remoteError="";
    if(["online","semantic-search"].includes(route()))render();
    try {
      if(task)await task();
      const devices=(await onlineRequest()).devices;
      remoteSignedOut=false;
      if(route()==="semantic-search"){
        for(let i=0;i<devices.length;i+=4){
          await Promise.all(devices.slice(i,i+4).filter(d=>d.connected&&d.device_id!==localSession?.device?.id).map(async d=>{
            try {d.semantic=(await semanticRemoteRequest(d.device_id)).semantic;}
            catch(error){d.semanticProblem=error.message;}
          }));
          if(remoteSignedOut)throw new Error("Sign in with Siglet to continue.");
        }
      }
      remoteDevices=devices;
      remoteSignedOut=false;
      ++accountCheck;
      showAccountState(true);
    }catch(error){
      remoteError=error.message||"Could not reach RAGO Online.";
      remoteDevices=null;
    }finally{
      remoteBusy=false;
      if(route()!=="online")remoteCredential=null;
      if(["online","semantic-search"].includes(route()))render();
    }
  }

  async function remoteLogout() {
    if(remoteBusy||preview||location.origin!=="https://rago.siglet.app"||!accountSignedIn)return;
    remoteBusy=true;
    remoteError="";
    render();
    try {
      const response=await fetch("/logout",{method:"POST",credentials:"same-origin",cache:"no-store"});
      if(!response.ok)throw new Error("Could not sign out. Try again.");
      remoteDevices=null;
      remoteCredential=null;
      remoteSignedOut=true;
      ++accountCheck;
      showAccountState(false);
    }catch(error){
      remoteError=error.message||"Could not sign out.";
      toast(remoteError);
    }finally{
      remoteBusy=false;
      if(["online","semantic-search"].includes(route()))render();
    }
  }

  function devices() {
    const realDevice=!preview?localSession?.device:null;
    const shownDevices=realDevice?[realDevice]:demoDevices;
    const hasDevices=shownDevices.length>0;
    const folderCount=demoFolders.filter(folder=>folder.deviceId===demoDevice.id).length;
    const indexingCount=demoFolders.filter(folder=>folder.deviceId===demoDevice.id&&folder.state==="indexing").length;
    return `<main class="page-content devices-content" id="main-content">
      <section class="devices-intro">
        <span class="devices-title-icon" aria-hidden="true">${icon("monitor")}</span>
        <div><h1>Your Devices</h1><p>RAGO Agents provide controlled access to folders on their own device.</p></div>
        <a class="button primary devices-add-link" href="#/add-device">${icon("plus","small")} Add your Device</a>
      </section>
      <div class="devices-layout">
        <section class="panel devices-list-panel" aria-label="Paired devices">
          <div class="devices-list-heading">
            <h2>${hasDevices?"Connected Devices":"Devices"}</h2>
            <span class="devices-count">${hasDevices?(realDevice?"1 local device":"1 sample device"):"0 connected"}</span>
          </div>
          ${hasDevices?shownDevices.map(device=>`<article class="device-card" data-device="${esc(device.id)}">
            <div class="device-card-top">
              <span class="device-computer" aria-hidden="true">${icon("monitor")}</span>
              <div class="device-identity"><h3>${esc(device.name)}</h3>
                <p>${esc(device.agent)} • ${esc(device.platform)} • ${realDevice?"local development":"sample device"}</p></div>
              <span class="status-pill good">${icon("check","small")} ${realDevice?"Local session":"Online • preview"}</span>
            </div>
            <div class="device-facts">
              <div><span>Folders</span><strong>${realDevice?(localSession.folders||[]).length:folderCount}</strong></div>
              <div><span>Indexing</span><strong>${realDevice?`${(localSession.folders||[]).filter(g=>g.indexed).length} indexed`:indexingCount?indexingCount+" in progress":"Up to date"}</strong></div>
              <div><span>Last seen</span><strong>${realDevice?"Verified this session":"Just now (sample)"}</strong></div>
            </div>
            <div class="device-card-actions">
              <a class="button primary" href="#/folders?device=${encodeURIComponent(device.id)}">${icon("folder","small")} View Folders</a>
              ${realDevice?`<button class="button secondary" data-do="disconnect-local">${icon("close","small")} Disconnect local</button>`:`<button class="button secondary" data-do="device-pairing-info">${icon("info","small")} About device access</button>`}
            </div>
          </article>`).join(""):`<div class="device-empty" role="status">
            <span class="device-empty-icon" aria-hidden="true">${icon("monitor")}</span>
            <h3>No devices paired</h3>
            <p>Connect a device running RAGO Agent to make its authorized folders available for indexing.</p>
            <div class="local-connect-actions"><a class="button primary" href="#/add-device">${icon("plus","small")} Add your Device</a><button class="button secondary" data-do="connect-local">${icon("link","small")} Connect Local Agent</button></div>
          </div>`}
        </section>
        <aside class="panel devices-guide" aria-label="How devices and folders work">
          <h2>${icon("layers")} How Devices &amp; Folders Work</h2>
          <ol>
            <li><strong>Connect a device</strong><span>Run RAGO Agent and complete verified device pairing.</span></li>
            <li><strong>Authorize its folders</strong><span>Each folder belongs to one device. Browser paths alone grant no access.</span></li>
            <li><strong>Index on that device</strong><span>Progress belongs to the folder and appears while a job runs.</span></li>
          </ol>
          <div class="devices-guide-note">${icon("info","small")} ${realDevice?"Local-only RAGO: choose approved folders on this device, index and search without relay.":"Connect the RAGO Agent to choose folders and manage indexing on this computer."}</div>
        </aside>
      </div>
    </main>`;
  }
  const helpAgentUrl="https://rago.siglet.app/llms.txt";
  const helpAgentPrompt="Read "+helpAgentUrl+" and help me set up RAGO. Ask for my approvals and verify that my AI can search.";
  const helpCommands={local:"npx --yes @human-agent/rago@latest",remote:"npx --yes @human-agent/rago@latest --remote",stdio:"npx --yes @human-agent/rago@latest --mcp-stdio"};
  const helpGuides=[
    {id:"setup",icon:"play",title:"Getting started",summary:"Follow these steps. You can skip the optional ones.",steps:[
      ["Start RAGO","Install Node.js 20 or later. Open PowerShell on Windows or Terminal on Mac or Linux. Run this command and keep the window open.","local"],
      ["Connect the web portal (optional)","Open Devices, choose Connect computer and copy the connection code from your RAGO terminal. Paste it in the connection box and click Connect computer. Skip this if you only use RAGO through an AI app."],
      ["Choose and index your folders","Open Folders or type setup in the RAGO terminal. Choose only the folders you want to search, confirm access on your computer, then index the files. Wait until indexing is complete."],
      ["Approve your Remote device (optional)","For access from another computer, start RAGO in Remote mode instead. Open the verification link in its terminal, sign in with Siglet, check your device and matching code, then approve. Skip this for Local.","remote"],
      ["Connect your AI","For Local, enable Local MCP in RAGO setup and add the server to your compatible AI app. For Remote, grant the AI access to an approved folder in Remote Devices. See Connect your AI for exact instructions."],
      ["Enable Semantic Search (optional)","Open Semantic Search, choose a connected device and select Download & Enable after accepting the model terms. Wait for Ready. Keyword search works without this download."]],links:[["Open device setup","#/add-device"],["Connect your AI","#/help?topic=ai"],["Open Semantic Search","#/semantic-search"],["Install Node.js","https://nodejs.org/en/download"]]},
    {id:"local-remote",icon:"monitor",title:"Local vs. Remote",summary:"Choose the right way to connect.",steps:[
      ["Local: use RAGO on your own computer","Choose Local when your AI app can run RAGO on the same computer. No account is required. After installation, local search can work offline.","local"],
      ["Remote: use RAGO from elsewhere","Run RAGO on the computer with your files. Sign in with Siglet if asked, check the device and code, and approve it. Keep RAGO running.","remote"],
      ["Give your AI access","Remote device approval does not give an AI access to files. First choose the folder on the computer, then grant the AI access in Remote Devices."]],links:[["Set up Local","#/add-device"],["Set up Remote","#/add-device?mode=remote"]]},
    {id:"folders",icon:"folder",title:"Devices & Folders",summary:"Choose computers and files to search.",steps:[
      ["Connect the web portal","Start RAGO, open Devices, choose Connect computer and enter the connection code from the terminal. This is optional if you use RAGO only through an AI app."],
      ["Choose a folder","Use Folders to select a folder on the connected computer. Confirm access on that computer. Alternatively, type setup in the RAGO terminal."],
      ["Build or update the index","Start indexing the approved folder. Wait until it is indexed. Reindex when your files change."],
      ["Remove access","Revoke the folder permission on the device when you no longer want RAGO to search it. Removing a permission does not delete your original files."]],links:[["Open Devices","#/devices"],["Open Folders","#/folders"]]},
    {id:"ai",icon:"link",title:"Connect your AI",summary:"Let a compatible AI app search your files.",steps:[
      ["Choose a compatible AI app","Look for custom MCP servers in the app's settings. MCP is the way your AI asks RAGO to search. Support varies by app and account."],
      ["Connect locally","Enable Local MCP in RAGO setup. For apps that launch a local MCP server, use the command below. If your app supports local HTTP, use the address and access token shown by RAGO.","stdio"],
      ["Connect remotely","Open Remote Devices, select your approved device, and grant the AI access to one approved folder. Configure the AI app with https://rago.siglet.app/mcp. For OAuth, sign in with Siglet, choose the Host Grant and confirm. For a static bearer client, use the access token shown once. Keep the token private."],
      ["Ask a question","Ask your AI to search your approved folder. Provide the exact device name and full folder path when your AI asks. Connection monitoring is planned for a future release."]],links:[["Local MCP settings","#/connections"],["Remote Devices","#/online"]]},
    {id:"semantic",icon:"layers",title:"Semantic Search",summary:"Find information by meaning, not just words.",steps:[
      ["Why use it?","Find related information even when the words you search for differ from the words in your files. Normal keyword search works without it."],
      ["Choose a device","Open Semantic Search and select the computer you want to enable. The device must be connected; remote control requires a compatible RAGO Agent."],
      ["Download and enable","Accept the model terms and choose Download & Enable. The first download is about 218.7 MB. Keep the device online until the download finishes."],
      ["Wait for Ready","RAGO prepares the search index on that device. You can cancel or disable the feature. Your original files stay on the device."]],links:[["Open Semantic Search","#/semantic-search"]]},
    {id:"troubleshooting",icon:"refresh",title:"Troubleshooting",summary:"Fix connection and search problems.",steps:[
      ["Command not found","Install Node.js 20 or later, close and reopen the terminal, then run the RAGO command again.","local"],
      ["Computer not connected","Check that RAGO is running. For web portal pairing, use a fresh connection code from the terminal. Do not share the code."],
      ["Remote device offline","Make sure the computer is awake, has internet access and is running RAGO in Remote mode. Check Remote Devices."],
      ["AI cannot find my files","Check that the folder is approved and indexed, and MCP access is enabled or granted to that AI. Check the selected device and exact folder path."],
      ["Model download failed","Check the device's internet connection and available disk space. Open Semantic Search to retry. Keyword search remains available."]],links:[["Device setup","#/add-device"],["Remote Devices","#/online"],["Semantic Search","#/semantic-search"]]},
    {id:"privacy",icon:"shield",title:"Privacy & Security",summary:"Understand what stays on your computer.",steps:[
      ["Your files stay on your device","RAGO builds and stores its index on your computer. It does not upload your whole folder or index to a RAGO cloud service."],
      ["You choose which folders to share","Only approved folders can be searched. Connecting a device or signing in does not grant an AI access to your files."],
      ["Your AI receives search results","When you use an AI app, RAGO can return relevant passages and file information to that app. With Remote, results travel through the relay. Your AI provider may process them under its own privacy rules."],
      ["Stay in control","Revoke folder permissions on the device, disable Local MCP, or revoke remote host access. Keep connection codes and access tokens private."]],links:[["Manage Folders","#/folders"],["Manage Remote access","#/online"]]}
  ];
  const helpFaq=[
    ["Do I need a Siglet account?","No for Local. Sign in with Siglet to approve and manage Remote devices."],
    ["Where are my files stored?","Files and indexes stay on the computer that owns them. Your AI receives relevant search results when you grant access."],
    ["Why is my computer offline?","Check that the computer is awake and RAGO is running. Remote mode also needs internet access."],
    ["What is indexing?","RAGO prepares a searchable list of information from the folders you choose, so searches are faster."],
    ["Do I need Semantic Search?","No. Keyword search works without it. Semantic Search is optional and helps find related meanings."],
    ["Can I stop an AI from accessing my files?","Yes. Disable Local MCP, revoke remote host access, or revoke the folder permission on the device."]
  ];
  const helpArt={
    terminal:"Open a terminal and start RAGO.",
    pair:"Copy the connection code from the terminal into RAGO.",
    folder:"Choose a folder on your computer.",
    index:"RAGO prepares documents for searching.",
    ai:"Connect a compatible AI app to RAGO.",
    download:"Download the optional search model on your device.",
    "action-terminal":"Run the RAGO command in a terminal.",
    "action-pair":"Copy the connection code into RAGO.",
    "action-folder":"Choose the folder you want to search.",
    "action-remote-approval":"Review your own device and matching code before approving Remote access.",
    "action-ai":"Connect your AI app to RAGO.",
    "action-download":"Enable the optional Semantic Search model and wait for completion."
  };
  const helpStepArt={setup:["action-terminal","action-pair","action-folder","action-remote-approval","action-ai","action-download"],"local-remote":["terminal","ai"],folders:["pair","folder","index"],ai:["ai","terminal","ai"],semantic:[null,null,"download","index"],troubleshooting:["terminal","pair",null,null,"download"]};
  const helpIllustration=(id,decorative=false)=>id?`<img class="help-illustration" src="./assets/help-${id}.webp" alt="${decorative?"":esc(helpArt[id])}" width="${id.startsWith("action-")?800:520}" height="${id.startsWith("action-")?600:380}" loading="lazy">`:"";
  const helpHref=id=>"#/help?topic="+id;
  function helpPage(){
    const params=new URLSearchParams(location.hash.split("?")[1]||"");
    const selected=helpGuides.find(g=>g.id===params.get("topic"));
    const query=(params.get("q")||"").slice(0,120).trim();
    const search=`<form id="help-search-form" class="help-search" role="search"><label class="help-search-icon" for="help-query">${icon("search")}</label><input id="help-query" type="search" name="q" value="${esc(query)}" maxlength="120" placeholder="Search guides and answers..." aria-label="Search guides and answers"><button class="button primary" type="submit">Search</button>${query?'<a href="#/help" class="help-clear">Clear</a>':""}</form>`;
    const topicCard=g=>`<a class="help-topic" href="${helpHref(g.id)}"><span class="help-topic-icon">${icon(g.icon)}</span><span><strong>${esc(g.title)}</strong><small>${esc(g.summary)}</small></span>${icon("chevron-right","small")}</a>`;
    const faqCard=([q,a])=>`<details class="help-faq-item"><summary>${esc(q)}${icon("chevron-down","small")}</summary><p>${esc(a)}</p></details>`;
    const command=id=>`<div class="help-command"><code>${esc(helpCommands[id])}</code><button type="button" class="button secondary small" data-do="help-copy" data-id="${id}">Copy command</button></div>`;
    const guide=g=>`<section class="panel help-article" data-topic="${g.id}"><a class="help-back" href="#/help?browse=1">← All guides</a><div class="help-article-title"><span class="help-topic-icon">${icon(g.icon)}</span><div><h1>${esc(g.title)}</h1><p>${esc(g.summary)}</p></div></div>${g.id==="setup"?'<p class="help-illustration-note">Illustrations show the steps. Your actual screen may look different. Use the instructions beside each image.</p>':""}<ol class="help-guide-steps">${g.steps.map(([title,body,cmd],i)=>`<li><span class="help-number">${i+1}</span><div><h2>${esc(title)}</h2><p>${esc(body)}</p>${cmd?command(cmd):""}</div>${helpIllustration(helpStepArt[g.id]?.[i])}</li>`).join("")}</ol><div class="help-guide-actions">${g.links.map(([label,url],i)=>`<a class="button ${i?"secondary":"primary"}" href="${esc(url)}"${url.startsWith("https:")?' target="_blank" rel="noopener noreferrer"':""}>${esc(label)} ${icon("arrow-right","small")}</a>`).join("")}</div></section>`;
    if(selected)return `<main id="main-content" class="page-content help-content">${guide(selected)}</main>`;
    if(params.get("browse")==="1"&&!query)return `<main id="main-content" class="page-content help-content"><div class="help-intro"><h1>Guides &amp; answers</h1><p>Find instructions for any part of RAGO.</p>${search}<a class="help-back" href="#/help">← Help Center</a></div><div class="help-bottom"><section><h2>Explore by topic</h2><div class="help-topic-grid">${helpGuides.map(topicCard).join("")}</div></section><section><h2>Common questions</h2><div class="help-faq-list">${helpFaq.map(faqCard).join("")}</div></section></div></main>`;
    if(query){
      const words=query.toLowerCase().split(/\s+/);
      const matches=value=>words.every(word=>value.toLowerCase().includes(word));
      const guides=helpGuides.filter(g=>matches([g.title,g.summary,...g.steps.flat()].join(" ")));
      const faqs=helpFaq.filter(f=>matches(f.join(" ")));
      return `<main id="main-content" class="page-content help-content"><div class="help-intro"><h1>Search Help</h1>${search}</div><section class="panel help-results"><h2>Results for “${esc(query)}”</h2>${guides.length||faqs.length?`<div class="help-topic-grid">${guides.map(topicCard).join("")}</div><div class="help-faq-list">${faqs.map(faqCard).join("")}</div>`:'<p>No guides found. Try a different word, such as “connect”, “folder” or “remote”.</p>'}<a class="help-back" href="#/help?browse=1">Browse all guides</a></section></main>`;
    }
    const steps=[["monitor","Connect your computer","Start RAGO on the computer with your files."],["folder","Choose your folders","Choose which folders RAGO may search."],["layers","Index your files","Prepare your files for searching."],["link","Connect your AI","Use RAGO with a compatible AI app."]];
    return `<main id="main-content" class="page-content help-content">
      <div class="help-intro"><h1>How can we help?</h1><p>Choose how you want to get started with RAGO.</p></div>
      <section class="panel help-start" aria-labelledby="simple-start-title"><div class="help-start-copy"><span class="help-eyebrow">${icon("play","small")} Quick Start</span><h2 id="simple-start-title">Set up RAGO in 4 simple steps</h2><p>Connect your computer, choose your files and start searching with your AI.</p><a class="button primary" href="${helpHref("setup")}">Start setup guide ${icon("arrow-right","small")}</a></div><div class="help-step-grid">${steps.map(([ic,title,desc],i)=>`<a class="help-step-card" href="${helpHref(["setup","folders","folders","ai"][i])}"><span class="help-step-heading"><span class="help-number">${i+1}</span><strong>${title}</strong></span><span class="help-step-art">${helpIllustration(["terminal","folder","index","ai"][i],true)}</span><small>${desc}</small></a>`).join("")}</div></section>
      <section class="panel help-agent" aria-labelledby="help-agent-title">
        <div class="help-agent-intro"><span class="help-topic-icon">${icon("sparkles")}</span><div><h2 id="help-agent-title">Let your AI agent set up RAGO</h2><p>Copy this request into your AI assistant to get help installing RAGO and connecting MCP.</p></div></div>
        <div class="help-agent-request"><p>${esc(helpAgentPrompt).replace(esc(helpAgentUrl),`<a href="${esc(helpAgentUrl)}" target="_blank" rel="noopener noreferrer"><strong>${esc(helpAgentUrl)}</strong></a>`)}</p><button type="button" class="button primary" data-do="help-copy" data-id="agent">Copy setup request</button></div>
        <div class="help-agent-foot"><p>You choose which folders to share and approve access.</p><a href="${helpAgentUrl}" target="_blank" rel="noopener noreferrer">View instructions (llms.txt) ${icon("arrow-right","small")}</a></div>
      </section>
      <div class="help-more"><a class="help-start-guides" href="#/help?browse=1">Browse all guides and answers ${icon("chevron-right","small")}</a></div>
    </main>`;
  }

  function placeholder(page) {
    const [ic,title,subtitle,empty,description]=other[page]||other.help;
    return `<main id="main-content" class="page-content placeholder-page">
      <div class="placeholder-head"><span class="stat-icon">${icon(ic)}</span>
        <div><h1>${title}</h1><p>${subtitle}</p></div>
      </div>
      <section class="panel placeholder-card">
        <h2>${empty}</h2><p>${description}</p>
        ${page==="connections"?`<div class="notice">${icon("info","small")} ${mcpMonitoringNotice}</div>`:""}
        ${preview?`<div class="notice">${icon("info","small")} Sample data for design preview.</div>`:""}
        <div style="display:flex;gap:12px;flex-wrap:wrap;margin-top:22px;">
          ${page==="connections"&&!preview?`<button class="button primary" data-do="connect-local">Connect computer</button><a class="button secondary" href="#/online">Remote Devices</a>`:`<a class="button primary" href="#/folders">${icon("folder","small")} Folders</a><a class="button secondary" href="#/overview">${icon("home","small")} Overview</a>`}
        </div>
      </section>
    </main>`;
  }
  function modalHTML() {
    if(!overlay)return "";
    let part="";
    if(overlay==="add-draft") part=`<h2>Save folder path draft</h2>
      <p>Path: <strong style="overflow-wrap:anywhere;color:#27214d">${esc(pendingPath)}</strong></p>
      <p>Saving this draft does <strong>not</strong> grant access to the local folder, validate a path or start indexing.</p>
      <label class="checkbox-line"><input type="checkbox" id="draft-ok">
        I understand this is a browser-only draft, not a device permission.</label>
      <div class="modal-actions">
        <button class="button secondary" data-do="close-modal">Cancel</button>
        <button class="button primary" data-do="save-draft">Save draft</button>
      </div>`;
    else if(overlay.startsWith("remove:")){
      const i=Number(overlay.split(":")[1])-(preview?demoFolders.length:0);
      part=`<h2>Remove browser draft?</h2><p>${esc(drafts()[i]||"")}</p>
        <p>This will remove only the local draft. No device permissions exist in this preview.</p>
        <div class="modal-actions"><button class="button secondary" data-do="close-modal">Cancel</button>
          <button class="button primary" data-do="confirm-remove" data-index="${i}">Remove draft</button></div>`;
    }
    else if(overlay==="how") part=`<h2>How RAGO works</h2>
      <p>1. Pair a local RAGO Agent.<br>2. Authorize specific folders on that device.<br>
      3. Index documents with BM25, ripgrep and FractalRAG.<br>
      4. Authorize ChatGPT or Claude independently to retrieve evidence using MCP.</p>
      <p>Device pairing, indexing, SSO and MCP are not implemented by this frontend-only preview.</p>
      <div class="modal-actions"><button class="button primary" data-do="close-modal">Got it</button></div>`;
    else if(overlay==="citations") part=`<h2>Source citations</h2>
      <p>Verified evidence may cite a PDF page, Word heading, line or original source location.
      This preview does not fabricate real citation spans.</p>
      <div class="modal-actions"><button class="button primary" data-do="close-modal">Close</button></div>`;
    else if(overlay==="connect-local") part=`<h2>Connect to your computer</h2>
      <p>Connect RAGO to this computer so you can search your files securely.</p>
      <p class="local-connect-step"><strong>1. Open a terminal and run this command</strong></p>
      ${commandBox(npmCommand+"@latest","copy-local-launch","local-launch-command")}
      <details class="local-connect-help"><summary>Need help getting started?</summary><p>Install <a href="https://nodejs.org/en/download" target="_blank" rel="noopener noreferrer">Node.js 20 or later</a> first. Open PowerShell on Windows or Terminal on macOS or Linux. Paste the command, press Enter, and keep the window open.</p></details>
      <form id="local-connect-form" class="local-connect-form">
        <label for="local-token">2. Enter your connection code</label>
        <p class="local-connect-hint" id="local-code-hint">Copy the pairing code shown in your terminal. It expires after 10 minutes.</p>
        <input id="local-token" type="password" autocomplete="off" spellcheck="false" maxlength="256" required aria-describedby="local-code-hint" placeholder="Enter connection code">
        <p id="local-connect-error" class="local-connect-error" role="alert" hidden></p>
        <p class="local-connect-privacy">Your files stay on your computer. You choose which folders RAGO can access.</p>
        <div class="modal-actions"><button class="button secondary" type="button" data-do="close-modal">Cancel</button>
          <button class="button primary" type="submit">Connect computer</button></div>
      </form>`;
    else if(overlay==="revoke-grant"&&pendingGrant) part=`<h2>Revoke folder access?</h2>
      <p>RAGO will immediately remove its permission and delete the indexed local corpus for this grant.</p>
      <div class="modal-actions"><button class="button secondary" data-do="close-modal">Cancel</button>
        <button class="button primary" data-do="confirm-revoke-grant">Revoke permission</button></div>`;
    else if(overlay==="device-pairing-info") part=`<h2>Connect a RAGO device</h2>
      <p>Install and run RAGO Agent on the intended device. Pair it through a verified, authenticated control plane, then authorize specific folders on that device.</p>
      <p>This is a static design preview: it cannot pair a device, grant filesystem permission or start indexing.</p>
      <div class="modal-actions"><button class="button primary" data-do="close-modal">Got it</button></div>`;
    else if(overlay==="progress-detail") part=`<h2>Indexing preview details</h2>
      <p>The progress, counts and duration on the preview screen are illustrative fixtures, not measured Agent data.</p>
      <div class="modal-actions"><button class="button primary" data-do="close-modal">Close</button></div>`;
    else part=`<h2>Preview only</h2><p>No live Agent, device, MCP or provider action is available in this static frontend.</p>
      <div class="modal-actions"><button class="button primary" data-do="close-modal">Close</button></div>`;
    return `<div class="backdrop" data-do="backdrop"><section class="modal" role="dialog" aria-modal="true" aria-label="RAGO action">
      <button class="modal-close" data-do="close-modal" aria-label="Close">${icon("close")}</button>${part}</section></div>`;
  }
  function render() {
    const page=route();
    document.body.className=page==="folders"?"view-folders":"view-overview";
    document.title=`RAGO Knows Best — ${routes[page]??"Page not found"}`;
    app.innerHTML=`<div class="app-shell${drawer?" drawer-open":""}">
      <div class="mobile-shade" data-do="close-drawer"></div>${sidebar(page)}
      <div class="main-shell">${topbar(page)}
        ${page==="overview"?overview():page==="folders"?folders():page==="devices"?devices():page==="add-device"?addDevice():page==="online"?onlinePage():page==="approve-device"?approvalPage():page==="search"?searchPage():page==="semantic-search"?semanticPage():page==="help"?helpPage():page==="connections"&&localSession&&!preview?mcpPage():placeholder(page)}
      </div>${modalHTML()}
    </div>`;
    if(page==="folders") {
      const left=app.querySelector(".folders-left");
      const progress=left?.querySelector(".indexing-progress-panel");
      const table=left?.querySelector(".folder-table-panel");
      const title=left?.querySelector(".section-title-row");
      if(left && progress && table) left.insertBefore(progress,table);
      if(title && table) table.prepend(title);
    }
    if(overlay==="connect-local")app.querySelector("#local-token")?.focus({preventScroll:true});
    else if(overlay)app.querySelector(".modal-close")?.focus({preventScroll:true});
  }
  function toast(message) {
    document.querySelector(".toast")?.remove();
    const el=document.createElement("div");el.className="toast";el.setAttribute("role","status");
    el.textContent=message;document.body.append(el);
    clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.remove(),4200);
  }
  function stopHeartbeat() {
    if(heartbeatTimer)clearInterval(heartbeatTimer);
    heartbeatTimer=0;
  }
  async function checkLocalSession() {
    if(activeOperation)return;
    const session=localSession;
    if(!session?.access_token)return;
    const controller=new AbortController();
    const timeout=setTimeout(()=>controller.abort(),4500);
    try {
      const response=await fetch(localEndpoint+"/v1/session",{method:"GET",mode:"cors",cache:"no-store",
        headers:{"Authorization":"Bearer "+session.access_token},signal:controller.signal});
      if(!response.ok)throw new Error("Session expired or revoked.");
      const data=await response.json();
      if(data.schema!==2||data.mode!=="local")throw new Error("Invalid Local Agent session.");
      if(localSession===session&&(JSON.stringify(data.folders)!==JSON.stringify(session.folders)||
         JSON.stringify(data.capabilities)!==JSON.stringify(session.capabilities)||JSON.stringify(data.semantic)!==JSON.stringify(session.semantic))){
        localSession={...data,access_token:session.access_token};if(route()!=="help")render();
      }
    } catch {
      if(localSession===session){stopHeartbeat();localSession=null;searchResults=null;searchQuery="";render();toast("Local Agent disconnected or session expired.");}
    } finally {clearTimeout(timeout);}
  }
  async function disconnectLocal() {
    const session=localSession;
    if(!session?.access_token)return;
    stopHeartbeat();
    localSession=null;searchResults=null;searchQuery="";overlay=null;render();
    const controller=new AbortController();
    const timeout=setTimeout(()=>controller.abort(),4500);
    try {
      const response=await fetch(localEndpoint+"/v1/disconnect",{method:"POST",mode:"cors",cache:"no-store",
        headers:{"Authorization":"Bearer "+session.access_token},signal:controller.signal});
      if(!response.ok)throw new Error("Server did not confirm revocation.");
      toast("Local session revoked. Check the terminal for a new pairing code.");
    } catch {
      toast("Browser session cleared. Restart the Agent to revoke its old session if still running.");
    } finally {clearTimeout(timeout);}
  }
  async function connectLocal() {
    const field=document.getElementById("local-token");
    const token=field?.value.trim()||"";
    const error=document.getElementById("local-connect-error");
    const submit=document.querySelector("#local-connect-form button[type=submit]");
    if(!/^[0-9a-fA-F]{64}$/.test(token)){error.textContent="Enter the 64-character code from the RAGO terminal.";error.hidden=false;return;}
    submit.disabled=true;
    error.hidden=true;
    const controller=new AbortController();
    const timeout=setTimeout(()=>controller.abort(),4500);
    try {
      const response=await fetch(localEndpoint+"/v1/pair",{method:"POST",mode:"cors",cache:"no-store",
        headers:{"Content-Type":"application/json"},body:JSON.stringify({code:token}),signal:controller.signal});
      if(!response.ok){
        const reason=response.status===401?"Pairing code was not accepted.":
          response.status===410?"Pairing code expired or already used. Restart the Agent or disconnect the existing session.":
          response.status===429?"Too many attempts. Try again later.":"Local Agent returned HTTP "+response.status;
        throw new Error(reason);
      }
      const session=await response.json();
      if(session.schema!==2||session.mode!=="local"||!session.device||
         typeof session.device.id!=="string"||!Array.isArray(session.folders)||
         typeof session.capabilities?.indexing!=="boolean"||!(/^[0-9a-f]{64}$/).test(session.access_token))
        throw new Error("Unsupported Local Agent response.");
      localSession=session;
      if(route()==="semantic-search")semanticSelection="local:"+session.device.id;
      searchResults=null;searchQuery="";
      field.value="";
      overlay=null;
      stopHeartbeat();
      heartbeatTimer=setInterval(checkLocalSession,3000);
      if(route()==="add-device")location.hash="#/devices";
      render();
      toast("Local Agent authenticated. You can choose folders and enable local MCP.");
    } catch(err) {
      const message=err?.name==="AbortError"?"Local Agent did not respond. Check the terminal.":
        (err instanceof TypeError?"Cannot reach Local Agent. Start RAGO with npx --yes @human-agent/rago first.":err.message);
      if(error){error.textContent=message;error.hidden=false;}
    } finally {
      clearTimeout(timeout);
      if(submit.isConnected)submit.disabled=false;
    }
  }

  async function nativeRequest(endpoint, payload=null, timeoutMs=120000) {
    const session=localSession;
    if(!session?.access_token)throw new Error("Connect Local Agent first.");
    const ctrl=new AbortController();
    const timer=setTimeout(()=>ctrl.abort(),timeoutMs);
    try {
      const response=await fetch(localEndpoint+endpoint,{
        method:payload===null?"GET":"POST",
        mode:"cors",cache:"no-store",
        headers:{
          "Authorization":"Bearer "+session.access_token,
          ...(payload===null?{}:{"Content-Type":"application/json"})
        },
        ...(payload===null?{}:{body:JSON.stringify(payload)}),
        signal:ctrl.signal
      });
      const data=await response.json();
      if(!response.ok)throw new Error(data.detail||data.error||"Agent request failed.");
      return data;
    } finally {clearTimeout(timer);}
  }
  async function refreshLocalData() {
    const session=localSession;
    if(!session)return;
    const data=await nativeRequest("/v1/session");
    if(localSession===session){
      localSession={...data,access_token:session.access_token};
      render();
    }
  }
  async function localWork(task,success) {
    if(activeOperation)return;
    activeOperation=true;
    try{
      const data=await task();
      if(localSession)await refreshLocalData();
      if(success)toast(success(data));
      return data;
    }catch(error){
      toast(error?.name==="AbortError"?"RAGO operation timed out. Check the Agent.":"RAGO: "+(error?.message||error));
      return null;
    }finally{activeOperation=false;if(route()==="semantic-search")render();}
  }
  async function grantNativeFolder() {
    toast("Choose a folder in the native RAGO dialog. You can cancel without granting access.");
    await localWork(()=>nativeRequest("/v1/folders/select",{},300000),data=>
      data.cancelled?"Folder selection cancelled.":"Folder permission granted. Click Index / Reindex.");
  }
  function grantAtIndex(index) {
    const grants=localSession?.folders||[];
    return grants[index]?.id||null;
  }
  async function localIndex(id) {
    if(!id)return toast("No authorized folder selected.");
    toast("Indexing authorized local files. This may take a while.");
    await localWork(()=>nativeRequest("/v1/folders/index",{grant_id:id},180000),
      data=>`Indexed ${data.documents} local text documents. ${data.skipped} skipped.`);
  }
  async function toggleMcp() {
    const enabling=!localSession?.capabilities?.mcp;
    await localWork(()=>nativeRequest("/v1/mcp",{enabled:enabling}),
      ()=>enabling?"Local MCP enabled. Configure Antigravity with the command shown.":"Local MCP disabled for all future tool calls.");
  }
  async function queryLocal() {
    const query=document.getElementById("local-search-input")?.value.trim()||"";
    if(!query)return;
    searchQuery=query;
    const result=await localWork(()=>nativeRequest("/v1/search",{query,max_results:10},120000));
    if(result){searchResults=result;render();}
  }
  const isAbsolute=path=>
    (/^[a-zA-Z]:[\\/][^<>|"*?\u0000-\u001f]*$/.test(path) ||
     /^\\\\[^\\/\s]+\\[^\\/\s]+(?:\\[^<>|"*?\u0000-\u001f]*)?$/.test(path) ||
     /^\/(?!\/)[^\u0000-\u001f]*$/.test(path));

  document.addEventListener("submit",e=>{
    const form=e.target;
    if(form.id==="help-search-form"){e.preventDefault();const query=String(Object.fromEntries(new FormData(form)).q||"").trim().slice(0,120);location.hash=query?"#/help?q="+encodeURIComponent(query):"#/help?browse=1";return;}
    if(form.matches?.("[data-remote-grant]")){
      e.preventDefault();
      const fields=Object.fromEntries(new FormData(form));
      if(!isAbsolute(fields.path)){
        remoteError="Enter an absolute Windows, UNC or POSIX folder path.";
        form.closest("main").querySelector(".remote-error").textContent=remoteError;
      }else{
        const id=form.dataset.id;
        const current=remoteDevices?.find(device=>device.device_id===id);
        if(current?.host_grant&&!window.confirm("Replace the current host grant and invalidate its credential?"))return;
        if(remoteCredential&&!window.confirm("Discard the credential currently shown?"))return;
        remoteWork(async()=>{
          const result=await onlineRequest("/"+encodeURIComponent(id)+"/host","POST",fields);
          remoteCredential={id,kind:"host",token:result.host_token};
        });
      }
      return;
    }
    if(e.target.id==="local-connect-form"){e.preventDefault();connectLocal();return;}
    if(e.target.id==="local-search-form"){e.preventDefault();queryLocal();return;}
    if(e.target.id!=="folder-form")return;
    e.preventDefault();
    const value=document.getElementById("folder-path").value.trim();
    const error=document.getElementById("folder-error");
    if(!value||value.length>1024||!isAbsolute(value)){
      error.textContent="Enter an absolute Windows, UNC or POSIX folder path.";error.hidden=false;return;
    }
    if(drafts().some(p=>p.toLowerCase()===value.toLowerCase())){
      error.textContent="That path is already saved as a draft.";error.hidden=false;return;
    }
    pendingPath=value;overlay="add-draft";render();
  });
  document.addEventListener("click",e=>{
    const el=e.target.closest("[data-do]");
    if(!el){
      if(popup && !e.target.closest(".popover")){popup=null;render();}
      return;
    }
    const doIt=el.dataset.do;
    if(doIt==="backdrop" && e.target!==el)return;
    if(doIt==="backdrop"||doIt==="close-modal"){overlay=null;render();return;}
    if(doIt==="toggle-devices-group"){devicesExpanded=!devicesExpanded;render();return;}
    if(doIt==="semantic-select"){semanticSelection=(semanticSelection??(preview?"sample-download":null))===el.dataset.id?"closed":el.dataset.id;render();return;}
    if(doIt==="semantic-enable"){
      if(el.dataset.id?.startsWith("remote:")){semanticRemoteAction(el.dataset.id,true);return;}
      if(!localSession?.semantic||preview||el.dataset.id!=="local:"+localSession.device.id)return;
      if(window.confirm("Download and enable local EmbeddingGemma? By continuing you accept the linked Gemma Terms of Use and Prohibited Use Policy.")){
        localWork(()=>nativeRequest("/v1/semantic/enable",{accept_gemma_terms:true},10000),()=>"Semantic preparation started.");
      }
      return;
    }
    if(doIt==="semantic-disable"){
      if(el.dataset.id?.startsWith("remote:")){semanticRemoteAction(el.dataset.id,false);return;}
      if(!localSession?.semantic||preview||el.dataset.id!=="local:"+localSession.device.id)return;
      localWork(()=>nativeRequest("/v1/semantic/disable",{},10000),()=>"Semantic search disabled. Lexical search remains available.");
      return;
    }
    if(doIt==="remote-refresh"){remoteWork();return;}
    if(doIt==="remote-logout"){popup=null;remoteLogout();return;}
    if(doIt==="remote-copy"){
      if(!navigator.clipboard){toast("Clipboard unavailable. Allow clipboard access and try again.");return;}
      if(remoteCredential)navigator.clipboard.writeText(remoteCredential.token)
        .then(()=>toast("Credential copied. Clear your clipboard after use."))
        .catch(()=>toast("Clipboard unavailable. Allow clipboard access and try again."));
      return;
    }
    if(doIt==="remote-dismiss"){remoteCredential=null;render();return;}
    if(doIt==="remote-revoke-host"||doIt==="remote-revoke-device"){
      const id=el.dataset.id;
      const host=doIt==="remote-revoke-host";
      if(!window.confirm(host?"Revoke this host credential?":"Remove this device and revoke its host access?"))return;
      remoteWork(async()=>{
        await onlineRequest("/"+encodeURIComponent(id)+(host?"/host":""),"DELETE");
        if(remoteCredential?.id===id&&(!host||remoteCredential.kind==="host"))remoteCredential=null;
      });return;
    }
    if(doIt==="approval-refresh"){approvalWork();return;}
    if(doIt==="approval-approve"||doIt==="approval-deny"){approvalWork(doIt==="approval-approve");return;}
    if(doIt==="approval-signin"){
      const params=approvalParams();if(!params)return;
      try{sessionStorage.setItem("rago-pending-approval",JSON.stringify({hash:location.hash,expires:Date.now()+300000}));}
      catch{toast("Session storage unavailable. Sign in and reopen the Agent link.");return;}
      location.assign("/login/siglet");return;
    }
    if(doIt==="setup-remote"){setupMode="remote";setupStep=2;render();return;}
    if(doIt==="setup-next"){if(setupStep===1)setupMode="local";setupStep=Math.min(setupStep+1,3);render();return;}
    if(doIt==="setup-back"){setupStep=Math.max(setupStep-1,1);if(setupStep===1)setupMode="local";render();return;}
    if(["setup-copy","copy-local-mcp","copy-local-launch"].includes(doIt)){
      const command=doIt==="copy-local-launch"?npmCommand+"@latest":doIt==="copy-local-mcp"?npmCommand+" --mcp-stdio":setupCommand();
      if(!command)return;
      if(navigator.clipboard?.writeText){navigator.clipboard.writeText(command).then(()=>toast("Command copied.")).catch(()=>toast("Clipboard unavailable. Select and copy the command."));}
      else{const code=document.getElementById(doIt==="copy-local-launch"?"local-launch-command":doIt==="copy-local-mcp"?"local-mcp-command":"setup-command");const selection=getSelection();const range=document.createRange();if(code&&selection){range.selectNodeContents(code);selection.removeAllRanges();selection.addRange(range);}toast("Select and copy the command.");}
      return;
    }
    if(doIt==="connect-local"){overlay="connect-local";render();return;}
    if(doIt==="disconnect-local"){disconnectLocal();return;}
    if(doIt==="choose-local-folder"){grantNativeFolder();return;}
    if(doIt==="index-local-grant"){const id=grantAtIndex(Number(el.dataset.index));rowMenu=-1;localIndex(id);return;}
    if(doIt==="revoke-grant"){pendingGrant=el.dataset.grantId;rowMenu=-1;overlay="revoke-grant";render();return;}
    if(doIt==="confirm-revoke-grant"&&pendingGrant){const id=pendingGrant;pendingGrant=null;overlay=null;
      localWork(()=>nativeRequest("/v1/folders/revoke",{grant_id:id}),()=> "Folder permission revoked and local index removed.");return;}
    if(doIt==="mcp-toggle"){toggleMcp();return;}
    if(doIt==="mcp-copy"){const value=document.getElementById("mcp-config")?.textContent||"";
      navigator.clipboard?.writeText(value).then(()=>toast("Antigravity config copied.")).catch(()=>toast("Select and copy the config manually."));return;}
    if(doIt==="drawer"){drawer=!drawer;render();return;}
    if(doIt==="close-drawer"){drawer=false;render();return;}
    if(doIt==="help-copy"){
      const isAgent=el.dataset.id==="agent";
      const command=isAgent?helpAgentPrompt:Object.hasOwn(helpCommands,el.dataset.id)?helpCommands[el.dataset.id]:null;
      if(!command)return;
      if(navigator.clipboard?.writeText)navigator.clipboard.writeText(command).then(()=>toast(isAgent?"Setup request copied.":"Command copied.")).catch(()=>toast("Select and copy the text manually."));
      else toast("Select and copy the text manually.");
      return;
    }
    if(doIt==="notifications-pop"&&!notificationsEnabled)return;
    if(doIt.endsWith("-pop")){const v=doIt.slice(0,-4);popup=popup===v?null:v;render();if(popup==="account")refreshAccount();return;}
    if(doIt==="row-menu"){rowMenu=rowMenu===Number(el.dataset.index)?-1:Number(el.dataset.index);render();return;}
    if(doIt==="save-draft"){
      if(!document.getElementById("draft-ok")?.checked){toast("Please confirm this is a browser-only draft.");return;}
      const ds=drafts();
      if(ds.length>=16){toast("Maximum 16 drafts.");return;}
      if(!saveDrafts([...ds,pendingPath])){toast("Session storage unavailable. Not saved.");return;}
      const cameFromDeviceFilter=new URLSearchParams(location.hash.split("?")[1]||"").has("device");
      overlay=null;pendingPath="";
      if(cameFromDeviceFilter)location.hash="#/folders";
      render();
      toast(cameFromDeviceFilter?"Draft saved under All Folders. It has no assigned device or file permissions.":"Draft saved in this browser session. No file permissions were granted.");return;
    }
    if(doIt==="remove-draft"){rowMenu=-1;overlay=`remove:${el.dataset.index}`;render();return;}
    if(doIt==="confirm-remove"){
      const i=Number(el.dataset.index),ds=drafts();if(i>=0&&i<ds.length)ds.splice(i,1);
      saveDrafts(ds);overlay=null;render();toast("Browser draft removed.");return;
    }
    if(doIt==="reindex"){if(localSession){refreshLocalData().catch(()=>toast("Cannot refresh Agent."));return;}
      toast("No indexing started. A verified RAGO Agent is required.");return;}
    if(doIt==="view-folder"){overlay="sample";render();return;}
    if(doIt==="how"||doIt==="citations"||doIt==="progress-detail"||doIt==="device-pairing-info"){overlay=doIt;render();return;}
    if(doIt==="docs"){location.hash="#/help";return;}
    if(["folders","activity","connections"].includes(doIt)){location.hash=href(doIt);return;}
  });
  function openRoute(){
    clearInterval(semanticTimer);semanticTimer=0;
    if(route()==="add-device"){setupMode=new URLSearchParams(location.hash.split("?")[1]||"").get("mode")==="remote"?"remote":"local";setupStep=setupMode==="remote"?2:1;}
    if(route()==="online")remoteWork();
    else if(route()==="semantic-search"){
      remoteCredential=null;remoteWork();
      if(!preview&&location.origin==="https://rago.siglet.app")semanticTimer=setInterval(()=>{
        if(route()==="semantic-search"&&!overlay&&!popup&&!remoteSignedOut)remoteWork(undefined,true);
      },5000);
    }
    else if(route()==="approve-device"){remoteCredential=null;approvalWork();}
    else{remoteCredential=null;refreshAccount();}
  }
  window.addEventListener("hashchange",()=>{overlay=null;popup=null;rowMenu=-1;drawer=false;resetApproval();if(navDevices.some(([name])=>name===route()))devicesExpanded=true;openRoute();render();window.scrollTo(0,0);});
  document.addEventListener("keydown",e=>{if(e.key==="Escape"&&(overlay||popup||drawer||rowMenu>=0)){overlay=null;popup=null;drawer=false;rowMenu=-1;render();}});
  render();
  if(!resumeApprovalAfterLogin()){openRoute();render();}
})();
