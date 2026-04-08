const firebaseConfig = {
    apiKey: "AIzaSyDJgcEa9um119oR3-ACEiW0rjg-GNdtPdo",
    authDomain: "expensetracker-2c83f.firebaseapp.com",
    projectId: "expensetracker-2c83f",
    storageBucket: "expensetracker-2c83f.firebasestorage.app",
    messagingSenderId: "220314785009",
    appId: "1:220314785009:web:7f70c3e879bf4575d70550"
};

if (!firebase.apps.length) { firebase.initializeApp(firebaseConfig); }

const db   = firebase.firestore();
const auth = firebase.auth();

// ── CURRENCY ──────────────────────────────────────────────────────────────────
const SYMBOLS = { INR: "Rs.", USD: "$", EUR: "€", GBP: "£" };
function getCurrency() {
    var c = localStorage.getItem("nexus-currency") || "INR";
    return SYMBOLS[c] || "Rs.";
}
window.getCurrency = getCurrency;

let txns        = [];
window.txns     = txns;
let catChart    = null;
let flowChart   = null;
let unsubscribe = null;
let initialized = false;

window.uiToggle = function(id) {
    var el = document.getElementById(id);
    if (el) el.classList.toggle("hidden");
};

// ─────────────────────────────────────────────────────────────────────────────
// TOAST
// ─────────────────────────────────────────────────────────────────────────────
function showToast(msg, type) {
    type = type || "success";
    var toast = document.getElementById("nexus-toast");
    if (!toast) {
        toast = document.createElement("div");
        toast.id = "nexus-toast";
        toast.style.cssText = "position:fixed;bottom:28px;right:28px;z-index:9999;display:flex;align-items:center;gap:10px;padding:13px 20px;border-radius:13px;font-family:'DM Sans','Space Grotesk',sans-serif;font-size:13.5px;font-weight:600;box-shadow:0 8px 32px rgba(0,0,0,0.5);border:1px solid;pointer-events:none;transition:opacity 0.3s,transform 0.3s;opacity:0;transform:translateY(12px)";
        document.body.appendChild(toast);
    }
    var S = {
        success: { bg:"rgba(52,211,153,0.14)",  border:"rgba(52,211,153,0.4)",  color:"#34d399", icon:"✓" },
        error:   { bg:"rgba(248,113,113,0.14)", border:"rgba(248,113,113,0.4)", color:"#f87171", icon:"✕" },
        info:    { bg:"rgba(96,165,250,0.14)",  border:"rgba(96,165,250,0.4)",  color:"#60a5fa", icon:"i" },
        warn:    { bg:"rgba(251,191,36,0.14)",  border:"rgba(251,191,36,0.4)",  color:"#fbbf24", icon:"!" }
    };
    var s = S[type] || S.success;
    toast.style.background  = s.bg;
    toast.style.borderColor = s.border;
    toast.style.color       = s.color;
    toast.innerHTML = "<span style='font-size:17px;line-height:1'>" + s.icon + "</span> " + msg;
    toast.style.opacity   = "1";
    toast.style.transform = "translateY(0)";
    clearTimeout(toast._t);
    toast._t = setTimeout(function() {
        toast.style.opacity   = "0";
        toast.style.transform = "translateY(12px)";
    }, 3200);
}
window.showToast = showToast;

// ─────────────────────────────────────────────────────────────────────────────
// KEYBOARD SHORTCUTS
// ─────────────────────────────────────────────────────────────────────────────
document.addEventListener("keydown", function(e) {
    var tag = (document.activeElement ? document.activeElement.tagName : "").toLowerCase();
    if (tag === "input" || tag === "textarea" || tag === "select") return;
    if ((e.key === "i" || e.key === "I") && document.getElementById("uiInc")) {
        var el = document.getElementById("uiInc");
        if (el.classList.contains("hidden")) { window.uiToggle("uiInc"); showToast("Add Income opened  [I]", "info"); }
    }
    if ((e.key === "e" || e.key === "E") && document.getElementById("uiExp")) {
        var el2 = document.getElementById("uiExp");
        if (el2.classList.contains("hidden")) { window.uiToggle("uiExp"); showToast("Add Expense opened  [E]", "info"); }
    }
    if (e.key === "Escape") {
        document.querySelectorAll(".modal-backdrop:not(.hidden)").forEach(function(el) { el.classList.add("hidden"); });
    }
});

// ─────────────────────────────────────────────────────────────────────────────
// LOGIN EMAIL (EmailJS)
// ─────────────────────────────────────────────────────────────────────────────
var EMAILJS_PUBLIC_KEY  = "YOUR_EMAILJS_PUBLIC_KEY";
var EMAILJS_SERVICE_ID  = "YOUR_SERVICE_ID";
var EMAILJS_TEMPLATE_ID = "YOUR_TEMPLATE_ID";

function sendLoginEmail(user) {
    if (!EMAILJS_PUBLIC_KEY || EMAILJS_PUBLIC_KEY === "YOUR_EMAILJS_PUBLIC_KEY") return;
    var sessionKey = "nexus-login-mail-sent-" + user.uid;
    if (sessionStorage.getItem(sessionKey)) return;
    sessionStorage.setItem(sessionKey, "1");
    function doSend() {
        var now = new Date();
        var params = {
            to_email:   user.email,
            user_name:  user.displayName || user.email,
            login_time: now.toLocaleTimeString("en-IN", { hour:"2-digit", minute:"2-digit", hour12:true }),
            login_date: now.toLocaleDateString("en-IN", { weekday:"long", day:"numeric", month:"long", year:"numeric" }),
            app_name:   "Nexus Finance"
        };
        emailjs.init(EMAILJS_PUBLIC_KEY);
        emailjs.send(EMAILJS_SERVICE_ID, EMAILJS_TEMPLATE_ID, params)
            .then(function() { console.info("Login email sent to " + user.email); })
            .catch(function(err) { console.warn("Login email failed:", err); });
    }
    if (window.emailjs) { doSend(); }
    else {
        var s = document.createElement("script");
        s.src = "https://cdn.jsdelivr.net/npm/@emailjs/browser@3/dist/email.min.js";
        s.onload = doSend;
        document.head.appendChild(s);
    }
}
window.sendLoginEmail = sendLoginEmail;

// ─────────────────────────────────────────────────────────────────────────────
// GOALS
// ─────────────────────────────────────────────────────────────────────────────
var goalsUnsubscribe = null;

function initGoals(user) {
    if (goalsUnsubscribe) goalsUnsubscribe();
    var goalsContainer = document.getElementById("goalsBody");
    if (!goalsContainer) return;

    goalsUnsubscribe = db.collection("goals")
        .where("uid", "==", user.uid)
        .orderBy("t", "asc")
        .onSnapshot(function(snap) {
            var goals = snap.docs.map(function(doc) { return Object.assign({ id: doc.id }, doc.data()); });
            renderGoalsLive(goals);
        }, function() {
            db.collection("goals").where("uid", "==", user.uid).get().then(function(snap) {
                var goals = snap.docs.map(function(doc) { return Object.assign({ id: doc.id }, doc.data()); });
                goals.sort(function(a,b){ return (a.t||0)-(b.t||0); });
                renderGoalsLive(goals);
            });
        });
}

var GOAL_COLORS = ["#a78bfa","#34d399","#60a5fa","#f472b6","#fbbf24","#f87171","#22d3ee","#a3e635"];

function renderGoalsLive(goals) {
    var body = document.getElementById("goalsBody");
    if (!body) return;
    var sym  = getCurrency();
    var circ = 2 * Math.PI * 19;
    if (goals.length === 0) {
        body.innerHTML =
            "<div style='padding:32px 28px;text-align:center;'>" +
            "<div style='width:52px;height:52px;border-radius:14px;background:rgba(167,139,250,0.07);border:1px solid rgba(167,139,250,0.12);display:flex;align-items:center;justify-content:center;font-size:22px;color:rgba(167,139,250,0.3);margin:0 auto 12px'><i class='fas fa-bullseye'></i></div>" +
            "<div style='font-size:16px;color:rgba(255,255,255,0.3);margin-bottom:6px'>No goals yet</div>" +
            "<div style='font-size:13.5px;color:rgba(255,255,255,0.18)'>Click + to add your first goal</div>" +
            "</div>";
        return;
    }
    body.innerHTML = goals.map(function(g) {
        var color  = g.color || "#a78bfa";
        var pct    = Math.min(Math.round(((g.saved||0)/(g.target||1))*100), 100);
        var offset = circ - (pct/100)*circ;
        return "<div class='goal-row'>" +
            "<div class='goal-ring'><svg width='52' height='52' viewBox='0 0 52 52'>" +
            "<circle class='ring-bg' cx='26' cy='26' r='19'></circle>" +
            "<circle class='ring-val' cx='26' cy='26' r='19' stroke='" + color + "' stroke-dasharray='" + circ.toFixed(2) + "' stroke-dashoffset='" + offset.toFixed(2) + "'></circle>" +
            "</svg><div class='goal-pct' style='color:" + color + "'>" + pct + "%</div></div>" +
            "<div class='goal-info'><div class='goal-name'>" + escHtml(g.name) + "</div>" +
            "<div class='goal-deadline'><i class='fas fa-calendar-alt' style='font-size:10px;opacity:0.45'></i>&nbsp;Deadline: " + escHtml(g.deadline||"—") + "</div></div>" +
            "<div class='goal-amounts'><div class='goal-saved'>" + sym + Number(g.saved||0).toLocaleString("en-IN") + "</div>" +
            "<div class='goal-target'>of " + sym + Number(g.target||0).toLocaleString("en-IN") + "</div></div>" +
            "<div class='goal-actions'>" +
            "<button class='goal-act-btn' onclick=\"openEditGoal('" + g.id + "')\" title='Edit'><i class='fas fa-pencil-alt'></i></button>" +
            "<button class='goal-act-btn del' onclick=\"deleteGoal('" + g.id + "')\" title='Delete'><i class='fas fa-trash'></i></button>" +
            "</div></div>";
    }).join("");
}

function escHtml(s) {
    return String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
}

window.openAddGoal = function() {
    var m = document.getElementById("goalModal");
    if (!m) return;
    document.getElementById("goalModalTitle").textContent = "Add New Goal";
    document.getElementById("goalId").value    = "";
    document.getElementById("goalName").value  = "";
    document.getElementById("goalTarget").value= "";
    document.getElementById("goalSaved").value = "";
    document.getElementById("goalDeadline").value = "";
    var ci = Math.floor(Math.random()*GOAL_COLORS.length);
    document.getElementById("goalColor").value = GOAL_COLORS[ci];
    updateGoalColorSwatches(GOAL_COLORS[ci]);
    m.classList.remove("hidden");
};

window.openEditGoal = function(id) {
    var user = auth.currentUser;
    if (!user) return;
    db.collection("goals").doc(id).get().then(function(doc) {
        if (!doc.exists) return;
        var g = doc.data();
        var m = document.getElementById("goalModal");
        if (!m) return;
        document.getElementById("goalModalTitle").textContent = "Edit Goal";
        document.getElementById("goalId").value     = id;
        document.getElementById("goalName").value   = g.name    || "";
        document.getElementById("goalTarget").value = g.target  || "";
        document.getElementById("goalSaved").value  = g.saved   || "";
        document.getElementById("goalDeadline").value = g.deadline || "";
        document.getElementById("goalColor").value  = g.color   || GOAL_COLORS[0];
        updateGoalColorSwatches(g.color || GOAL_COLORS[0]);
        m.classList.remove("hidden");
    });
};

window.deleteGoal = function(id) {
    if (!confirm("Delete this goal?")) return;
    db.collection("goals").doc(id).delete()
        .then(function() { showToast("Goal deleted.", "error"); })
        .catch(function(err) { console.error(err); showToast("Delete failed.", "error"); });
};

function updateGoalColorSwatches(selected) {
    var container = document.getElementById("goalColorSwatches");
    if (!container) return;
    container.innerHTML = GOAL_COLORS.map(function(c) {
        return "<span onclick=\"selectGoalColor('" + c + "')\" style='display:inline-block;width:22px;height:22px;border-radius:50%;background:" + c + ";cursor:pointer;border:2px solid " + (c===selected?"#fff":"transparent") + ";transition:border 0.15s;margin:2px'></span>";
    }).join("");
}

window.selectGoalColor = function(c) {
    document.getElementById("goalColor").value = c;
    updateGoalColorSwatches(c);
};

window.submitGoalForm = function() {
    var user = auth.currentUser;
    if (!user) return;
    var id       = document.getElementById("goalId").value.trim();
    var name     = document.getElementById("goalName").value.trim();
    var target   = parseFloat(document.getElementById("goalTarget").value);
    var saved    = parseFloat(document.getElementById("goalSaved").value) || 0;
    var deadline = document.getElementById("goalDeadline").value.trim();
    var color    = document.getElementById("goalColor").value || GOAL_COLORS[0];
    if (!name || !target || target <= 0) { showToast("Please fill name and target amount.", "warn"); return; }
    var data = { uid:user.uid, name:name, target:target, saved:saved, deadline:deadline, color:color, t:Date.now() };
    var promise = id ? db.collection("goals").doc(id).update(data) : db.collection("goals").add(data);
    promise.then(function() {
        document.getElementById("goalModal").classList.add("hidden");
        showToast(id ? "Goal updated!" : "Goal added!", "success");
    }).catch(function(err) { console.error(err); showToast("Failed to save goal.", "error"); });
};

window.initGoals = initGoals;

// ─────────────────────────────────────────────────────────────────────────────
// AUTH + FORM LISTENERS
// ─────────────────────────────────────────────────────────────────────────────
auth.onAuthStateChanged(function(user) {
    if (!user) { window.location.href = "login.html"; return; }
    if (initialized) return;
    initialized = true;

    sendLoginEmail(user);
    if (document.getElementById("goalsBody")) { initGoals(user); }

    var incForm = document.getElementById("nexusIncForm");
    var expForm = document.getElementById("nexusExpForm");

    if (incForm) {
        incForm.addEventListener("submit", async function(e) {
            e.preventDefault();
            var amt  = parseFloat(document.getElementById("nexusIncAmt").value);
            var date = document.getElementById("nexusIncDate").value;
            if (!amt || amt <= 0 || !date) return;
            try {
                await db.collection("ledger").add({ uid:user.uid, type:"income", amount:amt, date:date, category:"Deposit", t:Date.now() });
                e.target.reset(); window.uiToggle("uiInc");
                showToast("Income added successfully!", "success");
            } catch(err) { console.error(err); showToast("Failed to add income.", "error"); }
        });
    }
    if (expForm) {
        expForm.addEventListener("submit", async function(e) {
            e.preventDefault();
            var cat  = document.getElementById("nexusExpCat").value;
            var amt  = parseFloat(document.getElementById("nexusExpAmt").value);
            var date = document.getElementById("nexusExpDate").value;
            if (!amt || amt <= 0 || !date) return;
            try {
                await db.collection("ledger").add({ uid:user.uid, type:"expense", amount:amt, date:date, category:cat, t:Date.now() });
                e.target.reset(); window.uiToggle("uiExp");
                showToast(cat + " expense recorded!", "info");
            } catch(err) { console.error(err); showToast("Failed to record expense.", "error"); }
        });
    }

    if (unsubscribe) unsubscribe();
    unsubscribe = db.collection("ledger")
        .where("uid", "==", user.uid)
        .onSnapshot(function(snap) {
            txns = snap.docs.map(function(doc) { return Object.assign({ id:doc.id }, doc.data()); })
                            .sort(function(a, b) { return b.t - a.t; });
            window.txns = txns;
            renderUI();
        });
});

// ─────────────────────────────────────────────────────────────────────────────
// RENDER UI
// ─────────────────────────────────────────────────────────────────────────────
function renderUI() {
    var table       = document.getElementById("tableBody");
    var balEl       = document.getElementById("balance");
    var sym         = getCurrency();
    var isTransPage = !!document.getElementById("rk-income");   // transactions page detection
    var inc = 0, exp = 0;

    if (table) table.innerHTML = "";

    txns.forEach(function(t) {
        var val = Number(t.amount) || 0;
        t.type === "income" ? (inc += val) : (exp += val);
        if (!table) return;

        if (isTransPage) {
            // ── TRANSACTIONS PAGE ROW ──
            // data-type, data-cat, data-date, data-amount  ← required for filter/sort
            var dateObj = new Date(t.date);
            var dateFmt = dateObj.toLocaleDateString("en-IN", { day:"numeric", month:"short", year:"numeric" });
            var dayFmt  = dateObj.toLocaleDateString("en-IN", { weekday:"short" });
            var catLower = (t.category || "general").toLowerCase();
            table.innerHTML +=
                "<tr data-type='" + t.type + "'" +
                "    data-cat='"  + (t.category || "General") + "'" +
                "    data-date='" + (t.date || "") + "'" +
                "    data-amount='" + val + "'>" +
                "<td><div class='date-cell'>" +
                    "<span class='date-main'>" + dateFmt + "</span>" +
                    "<span class='date-sub'>"  + dayFmt  + "</span>" +
                "</div></td>" +
                "<td><span class='type-badge " + catLower + "'>" + (t.category || "General") + "</span></td>" +
                "<td><span class='type-badge " + (t.type==="income"?"income":"expense") + "'>" +
                    (t.type === "income" ? "Income" : "Expense") +
                "</span></td>" +
                "<td class='" + (t.type==="income" ? "amt-pos" : "amt-neg") + "'>" +
                    (t.type==="income" ? "+" : "-") + sym + val.toLocaleString("en-IN") +
                "</td>" +
                "<td><button class='del-btn' onclick=\"delTx('" + t.id + "')\"><i class='fas fa-trash'></i> Delete</button></td>" +
                "</tr>";
        } else {
            // ── DASHBOARD ROW ──
            table.innerHTML +=
                "<tr><td>" + t.date + "</td>" +
                "<td><span class='tag " + (t.type==="income" ? "income" : (t.category||"general").toLowerCase()) + "'>" + (t.category||"General") + "</span></td>" +
                "<td class='amt " + t.type + "'>" + sym + val.toLocaleString("en-IN") + "</td>" +
                "<td><i class='fas fa-trash' style='cursor:pointer;opacity:0.6' onclick=\"delTx('" + t.id + "')\"></i></td></tr>";
        }
    });

    if (balEl) balEl.innerText = sym + (inc - exp).toLocaleString("en-IN");

    // dashboard KPI elements
    var tinEl = document.getElementById("totalIncome");
    var texEl = document.getElementById("totalExpense");
    var tcEl  = document.getElementById("totalCount");
    if (tinEl) tinEl.innerText = sym + inc.toLocaleString("en-IN");
    if (texEl) texEl.innerText = sym + exp.toLocaleString("en-IN");
    if (tcEl)  tcEl.innerText  = txns.length;

    updateCharts(inc, exp);
    updateExtras(inc, exp);

    // update footerCount on transactions page
    if (isTransPage) {
        var fc = document.getElementById("footerCount");
        var rc = document.getElementById("rowCount");
        if (fc) fc.textContent = "Showing " + txns.length + " transaction" + (txns.length!==1?"s":"");
        if (rc) rc.textContent = txns.length + " entr" + (txns.length!==1?"ies":"y");
    }

    // notify transactions page report card to refresh
    if (typeof window.onTxnsUpdated === "function") { window.onTxnsUpdated(); }

    // re-apply any active filters
    if (typeof window.filterTable === "function" && isTransPage) { window.filterTable(); }
}

// ─────────────────────────────────────────────────────────────────────────────
// EXTRAS — savings rate, top category, month compare, quick stats
// ─────────────────────────────────────────────────────────────────────────────
function updateExtras(inc, exp) {
    var sym      = getCurrency();
    var now      = new Date();
    var thisMo   = now.getFullYear() + "-" + String(now.getMonth()+1).padStart(2,"0");
    var lastDate = new Date(now.getFullYear(), now.getMonth()-1, 1);
    var lastMo   = lastDate.getFullYear() + "-" + String(lastDate.getMonth()+1).padStart(2,"0");

    var thisInc=0, thisExp=0, lastInc=0, lastExp=0;
    var catTotals = { Food:0, Travel:0, Bills:0, Shopping:0 };

    txns.forEach(function(t) {
        var val = Number(t.amount)||0;
        var mo  = t.date ? t.date.slice(0,7) : "";
        if (t.type === "income") {
            if (mo === thisMo) thisInc += val;
            if (mo === lastMo) lastInc += val;
        } else {
            if (mo === thisMo) thisExp += val;
            if (mo === lastMo) lastExp += val;
            if (catTotals[t.category] !== undefined) catTotals[t.category] += val;
        }
    });

    var savRate = inc>0 ? Math.max(0, Math.round(((inc-exp)/inc)*100)) : 0;
    var srEl = document.getElementById("savingsRate");
    if (srEl) { srEl.textContent = savRate+"%"; srEl.style.color = savRate>=20?"#10b981":savRate>=0?"#fbbf24":"#ef4444"; }
    var qsr = document.getElementById("qsSavRate");
    if (qsr) { qsr.textContent = savRate+"%"; qsr.style.color = savRate>=20?"var(--green)":"#fbbf24"; }

    var expenseTxns = txns.filter(function(t){ return t.type!=="income"; });
    var totalExpAmt = expenseTxns.reduce(function(s,t){ return s+(Number(t.amount)||0); },0);
    var avg     = expenseTxns.length>0 ? Math.round(totalExpAmt/expenseTxns.length) : 0;
    var largest = expenseTxns.reduce(function(max,t){ return Math.max(max,Number(t.amount)||0); },0);

    var qsAvgEl   = document.getElementById("qsAvg");
    var qsMaxEl   = document.getElementById("qsMax");
    var qsMonthEl = document.getElementById("qsMonth");
    if (qsAvgEl)   qsAvgEl.textContent   = sym+avg.toLocaleString("en-IN");
    if (qsMaxEl)   qsMaxEl.textContent   = sym+largest.toLocaleString("en-IN");
    if (qsMonthEl) qsMonthEl.textContent = sym+thisExp.toLocaleString("en-IN");

    var catTotal = Object.values(catTotals).reduce(function(s,v){ return s+v; },0);
    [
        { pct:"catFoodPct",   bar:"catFoodBar",   key:"Food"     },
        { pct:"catTravelPct", bar:"catTravelBar",  key:"Travel"   },
        { pct:"catBillsPct",  bar:"catBillsBar",   key:"Bills"    },
        { pct:"catShopPct",   bar:"catShopBar",    key:"Shopping" }
    ].forEach(function(c) {
        var p = catTotal>0 ? Math.round((catTotals[c.key]/catTotal)*100) : 0;
        var pctEl = document.getElementById(c.pct);
        var barEl = document.getElementById(c.bar);
        if (pctEl) pctEl.textContent = p+"%";
        if (barEl) barEl.style.width = p+"%";
    });

    var sorted  = Object.entries(catTotals).sort(function(a,b){ return b[1]-a[1]; });
    var topCat  = sorted[0];
    var tcNameEl = document.getElementById("topCatName");
    var tcAmtEl  = document.getElementById("topCatAmt");
    if (tcNameEl) tcNameEl.textContent = (topCat&&topCat[1]>0) ? topCat[0] : "None";
    if (tcAmtEl)  tcAmtEl.textContent  = (topCat&&topCat[1]>0) ? sym+topCat[1].toLocaleString("en-IN") : sym+"0";

    function setEl(id,val){ var el=document.getElementById(id); if(el) el.textContent=val; }
    setEl("thisMonthInc", sym+thisInc.toLocaleString("en-IN"));
    setEl("thisMonthExp", sym+thisExp.toLocaleString("en-IN"));
    setEl("thisMonthNet", sym+Math.abs(thisInc-thisExp).toLocaleString("en-IN"));
    setEl("lastMonthInc", sym+lastInc.toLocaleString("en-IN"));
    setEl("lastMonthExp", sym+lastExp.toLocaleString("en-IN"));
    setEl("lastMonthNet", sym+Math.abs(lastInc-lastExp).toLocaleString("en-IN"));

    var incChangeEl = document.getElementById("incChange");
    if (incChangeEl) {
        if (lastInc===0) { incChangeEl.textContent="--"; incChangeEl.style.color="rgba(255,255,255,0.3)"; }
        else { var p=Math.round(((thisInc-lastInc)/lastInc)*100); incChangeEl.textContent=(p>=0?"↑ ":"↓ ")+Math.abs(p)+"%"; incChangeEl.style.color=p>=0?"#10b981":"#ef4444"; }
    }
    var expChangeEl = document.getElementById("expChange");
    if (expChangeEl) {
        if (lastExp===0) { expChangeEl.textContent="--"; expChangeEl.style.color="rgba(255,255,255,0.3)"; }
        else { var p2=Math.round(((thisExp-lastExp)/lastExp)*100); expChangeEl.textContent=(p2>=0?"↑ ":"↓ ")+Math.abs(p2)+"%"; expChangeEl.style.color=p2>0?"#ef4444":"#10b981"; }
    }
}

// ─────────────────────────────────────────────────────────────────────────────
// CHARTS
// ─────────────────────────────────────────────────────────────────────────────
function updateCharts(inc, exp) {
    var el1 = document.getElementById("categoryChart");
    var el2 = document.getElementById("trendChart");
    if (!el1 || !el2) return;
    if (catChart)  { catChart.destroy();  catChart  = null; }
    if (flowChart) { flowChart.destroy(); flowChart = null; }

    catChart = new Chart(el1.getContext("2d"), {
        type:"doughnut",
        data:{ labels:["Income","Expense"], datasets:[{ data:[inc||0,exp||0], backgroundColor:["#10b981","#ef4444"], borderWidth:0 }] },
        options:{ responsive:true, maintainAspectRatio:false, plugins:{ legend:{ labels:{ color:"#ffffff", font:{ size:12 } } } } }
    });

    var dates = Array.from(new Set(txns.map(function(t){ return t.date; }))).sort().slice(-7);
    var timeline = dates.map(function(d) {
        return txns.filter(function(t){ return t.date===d; }).reduce(function(s,t){ return s+(t.type==="income"?t.amount:-t.amount); },0);
    });
    flowChart = new Chart(el2.getContext("2d"), {
        type:"line",
        data:{ labels:dates, datasets:[{ label:"Net Flow", data:timeline, borderColor:"#a855f7", backgroundColor:"rgba(168,85,247,0.15)", fill:true, tension:0.4, pointBackgroundColor:"#a855f7" }] },
        options:{ responsive:true, maintainAspectRatio:false,
            plugins:{ legend:{ labels:{ color:"#ffffff" } } },
            scales:{ x:{ ticks:{ color:"#aaa" }, grid:{ color:"rgba(255,255,255,0.05)" } }, y:{ ticks:{ color:"#aaa" }, grid:{ color:"rgba(255,255,255,0.05)" } } } }
    });
}

// ─────────────────────────────────────────────────────────────────────────────
// DELETE
// ─────────────────────────────────────────────────────────────────────────────
window.delTx = function(id) {
    if (confirm("Delete this transaction?")) {
        db.collection("ledger").doc(id).delete()
            .then(function(){ showToast("Transaction deleted.", "error"); })
            .catch(function(err){ console.error(err); showToast("Delete failed.", "error"); });
    }
};

// ─────────────────────────────────────────────────────────────────────────────
// FULL PDF EXPORT  (all transactions)
// ─────────────────────────────────────────────────────────────────────────────
window.exportPDF = function() {
    if (!txns || txns.length===0) { showToast("No transactions to export.", "info"); return; }
    var JPDF = (window.jspdf&&window.jspdf.jsPDF) || window.jsPDF || (typeof jsPDF!=="undefined"?jsPDF:null);
    if (!JPDF) { showToast("PDF engine loading, try again in a second.", "warn"); return; }

    var sym     = getCurrency();
    var now     = new Date();
    var dateStr = now.toLocaleDateString("en-IN", {day:"numeric",month:"long",year:"numeric"});
    var fileName= "nexus-transactions-"+now.toISOString().slice(0,10)+".pdf";

    var totalInc=0, totalExp=0;
    txns.forEach(function(t){ var v=Number(t.amount)||0; t.type==="income"?totalInc+=v:totalExp+=v; });
    var balance = totalInc-totalExp;
    var savRate = totalInc>0 ? Math.max(0,Math.round(((totalInc-totalExp)/totalInc)*100)) : 0;

    var doc   = new JPDF({orientation:"portrait",unit:"mm",format:"a4"});
    var pageW = doc.internal.pageSize.getWidth();
    var pageH = doc.internal.pageSize.getHeight();
    var ml=12,mr=12,cw=pageW-ml-mr;

    function fillRect(x,y,w,h,r,g,b){ doc.setFillColor(r,g,b); doc.rect(x,y,w,h,"F"); }

    fillRect(0,0,pageW,28,109,40,217);
    fillRect(0,0,pageW,1.5,139,92,246);
    doc.setFont("helvetica","bold"); doc.setFontSize(18); doc.setTextColor(255,255,255);
    doc.text("NEXUS",ml,12);
    doc.setFont("helvetica","normal"); doc.setFontSize(8); doc.setTextColor(210,195,255);
    doc.text("EXPENSE TRACKER  —  FULL TRANSACTION REPORT",ml,19);
    doc.setFont("helvetica","bold"); doc.setFontSize(8); doc.setTextColor(255,255,255);
    doc.text("Generated: "+dateStr,pageW-mr,12,{align:"right"});
    doc.setFont("helvetica","normal"); doc.setTextColor(210,195,255);
    doc.text(txns.length+" transactions",pageW-mr,19,{align:"right"});

    var cardY=33,cardH=20,cardGap=3,cardW=(cw-cardGap*3)/4;
    var cards=[
        {label:"NET BALANCE",   value:sym+balance.toLocaleString("en-IN"),  cr:109,cg:40, cb:217,br:237,bg:233,bb:254},
        {label:"TOTAL INCOME",  value:sym+totalInc.toLocaleString("en-IN"), cr:22, cg:163,cb:74, br:236,bg:253,bb:243},
        {label:"TOTAL EXPENSE", value:sym+totalExp.toLocaleString("en-IN"), cr:220,cg:38, cb:38, br:255,bg:241,bb:242},
        {label:"SAVINGS RATE",  value:savRate+"%",                           cr:217,cg:119,cb:6,  br:255,bg:251,bb:235}
    ];
    cards.forEach(function(card,i){
        var cx=ml+i*(cardW+cardGap);
        fillRect(cx,cardY,cardW,cardH,card.br,card.bg,card.bb);
        doc.setFillColor(card.cr,card.cg,card.cb); doc.rect(cx,cardY,2,cardH,"F");
        doc.setFont("helvetica","bold"); doc.setFontSize(6.5); doc.setTextColor(card.cr,card.cg,card.cb);
        doc.text(card.label,cx+5,cardY+6.5);
        doc.setFontSize(12); var maxW=cardW-7;
        while(doc.getTextWidth(card.value)>maxW&&doc.getFontSize()>7) doc.setFontSize(doc.getFontSize()-0.5);
        doc.text(card.value,cx+5,cardY+15);
    });

    var secY=cardY+cardH+9;
    doc.setFont("helvetica","bold"); doc.setFontSize(8.5); doc.setTextColor(109,40,217);
    doc.text("TRANSACTION HISTORY  ("+txns.length+" records)",ml,secY);
    doc.setDrawColor(109,40,217); doc.setLineWidth(0.4);
    doc.line(ml,secY+1.5,pageW-mr,secY+1.5);

    var tableY=secY+6, rowH=7.5;
    var colDate=ml, wDate=30, colCat=ml+wDate+2, wCat=40, colType=ml+wDate+wCat+4, wType=24;
    var colAmt=ml+wDate+wCat+wType+6, wAmt=cw-wDate-wCat-wType-6;

    fillRect(ml,tableY,cw,rowH,109,40,217);
    doc.setFont("helvetica","bold"); doc.setFontSize(7.5); doc.setTextColor(255,255,255);
    var hb=tableY+rowH-2.2;
    doc.text("DATE",colDate+2,hb); doc.text("CATEGORY",colCat+2,hb); doc.text("TYPE",colType+2,hb);
    doc.text("AMOUNT",colAmt+wAmt-2,hb,{align:"right"});

    var y=tableY+rowH;
    txns.forEach(function(t,i){
        if (y+rowH>pageH-14) {
            addPDFFooter(doc,pageW,pageH,ml,mr,dateStr);
            doc.addPage();
            fillRect(ml,14,cw,rowH,109,40,217);
            doc.setFont("helvetica","bold"); doc.setFontSize(7.5); doc.setTextColor(255,255,255);
            var hb2=14+rowH-2.2;
            doc.text("DATE",colDate+2,hb2); doc.text("CATEGORY",colCat+2,hb2); doc.text("TYPE",colType+2,hb2); doc.text("AMOUNT",colAmt+wAmt-2,hb2,{align:"right"});
            y=14+rowH;
        }
        i%2===0 ? fillRect(ml,y,cw,rowH,255,255,255) : fillRect(ml,y,cw,rowH,248,245,255);
        doc.setDrawColor(220,215,235); doc.setLineWidth(0.15); doc.rect(ml,y,cw,rowH);
        var val=Number(t.amount)||0, isInc=t.type==="income", bl=y+rowH-2.2;
        doc.setFont("helvetica","normal"); doc.setFontSize(7.5); doc.setTextColor(55,65,81);
        doc.text(t.date||"",colDate+2,bl); doc.text(t.category||"",colCat+2,bl);
        isInc ? doc.setTextColor(22,163,74) : doc.setTextColor(220,38,38);
        doc.setFont("helvetica","bold"); doc.text(isInc?"Income":"Expense",colType+2,bl);
        isInc ? doc.setTextColor(22,163,74) : doc.setTextColor(220,38,38);
        doc.setFontSize(8); doc.text((isInc?"+":"-")+sym+val.toLocaleString("en-IN"),colAmt+wAmt-2,bl,{align:"right"});
        y+=rowH;
    });

    addPDFFooter(doc,pageW,pageH,ml,mr,dateStr);
    doc.save(fileName);
    showToast("PDF downloaded successfully!", "success");
};

function addPDFFooter(doc,pageW,pageH,ml,mr,dateStr) {
    var fy=pageH-8;
    doc.setFillColor(245,243,255); doc.rect(0,fy-3,pageW,12,"F");
    doc.setFont("helvetica","normal"); doc.setFontSize(7); doc.setTextColor(150,140,180);
    doc.text("Nexus Finance  —  Confidential",ml,fy+2);
    if (dateStr) doc.text("Generated: "+dateStr,pageW-mr,fy+2,{align:"right"});
    doc.text("Page "+doc.internal.getCurrentPageInfo().pageNumber,pageW/2,fy+2,{align:"center"});
}

// ─────────────────────────────────────────────────────────────────────────────
// FULL CSV EXPORT
// ─────────────────────────────────────────────────────────────────────────────
window.exportCSV = function() {
    if (!txns || txns.length===0) { showToast("No transactions to export.", "info"); return; }
    var sym  = getCurrency();
    var rows = [["Date","Category","Type","Amount"]];
    txns.forEach(function(t) {
        rows.push([t.date, t.category, t.type, (t.type==="income"?"+":"-")+sym+Number(t.amount).toLocaleString("en-IN")]);
    });
    var csv  = rows.map(function(r){ return r.map(function(v){ return '"'+String(v).replace(/"/g,'""')+'"'; }).join(","); }).join("\n");
    var blob = new Blob(["\uFEFF"+csv],{type:"text/csv;charset=utf-8;"});
    var url  = URL.createObjectURL(blob);
    var a    = document.createElement("a");
    a.href=url; a.download="nexus-transactions-"+new Date().toISOString().slice(0,10)+".csv";
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(function(){ URL.revokeObjectURL(url); },1000);
    showToast("CSV downloaded successfully!", "success");
};

// ─────────────────────────────────────────────────────────────────────────────
// LOGOUT
// ─────────────────────────────────────────────────────────────────────────────
window.handleLogout = function() {
    if (unsubscribe) unsubscribe();
    if (goalsUnsubscribe) goalsUnsubscribe();
    auth.signOut().then(function() { window.location.href = "login.html"; });
};

console.log("NEXUS v5 — Unified report card + period exports + working filters");