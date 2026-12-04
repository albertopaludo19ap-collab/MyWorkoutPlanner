const SUPABASE_URL = "https://fbuvknnpcqzusddjukgx.supabase.co";
const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZidXZrbm5wY3F6dXNkZGp1a2d4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzIyNDIzOTgsImV4cCI6MjA4NzgxODM5OH0.32j900Y7f2cN8i7hL20v3aY6x7_2q0P1y5H8u4w0I2M";
const FOOD_APP_URL = "https://myfoodplanner.vercel.app";
const LOGO_TORO_URL = "./IMG_2986.jpeg";

const supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

const state = {
  user: null,
  exercises: [],
  days: [],
  planItems: [],
  logs: [],
  selectedDayId: null,
  activeTab: "dashboard"
};

const el = (id) => document.getElementById(id);

function syncLogoAssets() {
  if (el("authLogoImg")) el("authLogoImg").src = LOGO_TORO_URL;
  if (el("headerLogoImg")) el("headerLogoImg").src = LOGO_TORO_URL;
  if (el("favicon-link")) el("favicon-link").href = LOGO_TORO_URL;
  if (el("apple-icon-link")) el("apple-icon-link").href = LOGO_TORO_URL;
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function todayISO() {
  const now = new Date();
  const offset = now.getTimezoneOffset();
  const local = new Date(now.getTime() - offset * 60000);
  return local.toISOString().slice(0, 10);
}

function formatDateIT(isoStr) {
  if (!isoStr) return "";
  const parts = String(isoStr).slice(0, 10).split("-");
  if (parts.length !== 3) return isoStr;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function initLinks() {
  const foodLinks = [el("foodAppLink"), el("dashboardFoodBtn")].filter(Boolean);
  foodLinks.forEach((link) => {
    link.href = FOOD_APP_URL;
  });
}

function setActiveTab(tabName) {
  state.activeTab = tabName;
  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.tab === tabName);
  });
  document.querySelectorAll(".tab-panel").forEach((panel) => {
    panel.classList.toggle("hidden", panel.id !== `tab-${tabName}`);
  });
  if (tabName === "log") {
    updateLastExerciseHint();
  }
}

async function handleAuthSession(session) {
  syncLogoAssets();
  state.user = session?.user ?? null;

  if (!state.user) {
    el("authWrapper").classList.remove("hidden");
    el("appSection").classList.add("hidden");
    el("logoutBtn").classList.add("hidden");
    el("userEmailLabel").textContent = "Gestione allenamenti, scheda e carichi";
    return;
  }

  el("authWrapper").classList.add("hidden");
  el("appSection").classList.remove("hidden");
  el("logoutBtn").classList.remove("hidden");
  el("userEmailLabel").textContent = state.user.email || "Utente connesso";
  el("authMessage").textContent = "";

  if (!el("logDateInput").value) {
    el("logDateInput").value = todayISO();
  }

  await loadAllData();
}

async function signIn() {
  el("authMessage").textContent = "";
  const email = el("emailInput").value.trim();
  const password = el("passwordInput").value;
  if (!email || !password) {
    el("authMessage").textContent = "Inserisci email e password.";
    return;
  }

  const { error } = await supabaseClient.auth.signInWithPassword({ email, password });
  if (error) {
    el("authMessage").textContent = error.message;
  }
}

async function signUp() {
  el("authMessage").textContent = "";
  const email = el("emailInput").value.trim();
  const password = el("passwordInput").value;
  if (!email || !password) {
    el("authMessage").textContent = "Inserisci email e password per registrarti.";
    return;
  }

  const { error } = await supabaseClient.auth.signUp({ email, password });
  if (error) {
    el("authMessage").textContent = error.message;
  } else {
    el("authMessage").style.color = "#facc15";
    el("authMessage").textContent = "Registrazione inviata. Controlla l'email se è richiesta la conferma.";
  }
}

async function signOut() {
  await supabaseClient.auth.signOut();
}

async function loadAllData() {
  if (!state.user) return;
  const uid = state.user.id;

  const [exRes, daysRes, itemsRes, logsRes] = await Promise.all([
    supabaseClient.from("workout_exercises").select("*").eq("user_id", uid).order("name", { ascending: true }),
    supabaseClient.from("workout_days").select("*").eq("user_id", uid).order("created_at", { ascending: true }),
    supabaseClient.from("workout_plan_items").select("*").eq("user_id", uid).order("sort_order", { ascending: true }),
    supabaseClient.from("workout_logs").select("*").eq("user_id", uid).order("log_date", { ascending: false }).order("created_at", { ascending: false })
  ]);

  if (exRes.error) console.error("Errore esercizi:", exRes.error);
  if (daysRes.error) console.error("Errore giorni:", daysRes.error);
  if (itemsRes.error) console.error("Errore item scheda:", itemsRes.error);
  if (logsRes.error) console.error("Errore log:", logsRes.error);

  state.exercises = exRes.data || [];
  state.days = daysRes.data || [];
  state.planItems = itemsRes.data || [];
  state.logs = logsRes.data || [];

  if (!state.selectedDayId && state.days.length > 0) {
    state.selectedDayId = state.days[0].id;
  } else if (state.selectedDayId && !state.days.some((d) => d.id === state.selectedDayId)) {
    state.selectedDayId = state.days[0]?.id || null;
  }

  renderAll();
}

function getExerciseById(id) {
  return state.exercises.find((e) => e.id === id) || null;
}

function renderAll() {
  renderDashboard();
  renderExerciseSelects();
  renderExercisesList();
  renderPlanDays();
  renderSelectedDayPlan();
  renderHistory();
  updateLastExerciseHint();
}

function renderDashboard() {
  const today = todayISO();
  const todaySets = state.logs.filter((l) => String(l.log_date).slice(0, 10) === today).length;

  el("statTodaySets").textContent = String(todaySets);
  el("statDaysCount").textContent = String(state.days.length);
  el("statExercisesCount").textContent = String(state.exercises.length);

  const recent = state.logs.slice(0, 6);
  if (recent.length === 0) {
    el("dashboardRecentLogs").innerHTML = '<div class="muted">Nessuna serie registrata ancora.</div>';
    return;
  }

  el("dashboardRecentLogs").innerHTML = recent.map((log) => {
    const ex = getExerciseById(log.exercise_id);
    const exName = ex ? ex.name : "Esercizio";
    return `
      <div class="list-item">
        <div>
          <strong>${escapeHtml(exName)}</strong>
          <div class="muted">${formatDateIT(log.log_date)} · Serie #${escapeHtml(log.set_number)}</div>
          <div>
            <span class="badge">${escapeHtml(log.weight_kg)} kg</span>
            <span class="badge">${escapeHtml(log.reps)} reps</span>
            ${log.notes ? `<span class="badge">${escapeHtml(log.notes)}</span>` : ""}
          </div>
        </div>
      </div>
    `;
  }).join("");
}

function renderExerciseSelects() {
  const optionsHtml = state.exercises.length === 0
    ? '<option value="">Aggiungi prima un esercizio</option>'
    : state.exercises.map((ex) => {
        const sub = ex.sub_focus ? ` (${ex.sub_focus})` : "";
        return `<option value="${escapeHtml(ex.id)}">${escapeHtml(ex.name)}${escapeHtml(sub)}</option>`;
      }).join("");

  const prevPlanVal = el("planExerciseSelect").value;
  const prevLogVal = el("logExerciseSelect").value;
  const prevHistVal = el("historyFilterSelect").value;

  el("planExerciseSelect").innerHTML = optionsHtml;
  el("logExerciseSelect").innerHTML = optionsHtml;
  el("historyFilterSelect").innerHTML = '<option value="">Tutti gli esercizi</option>' + optionsHtml;

  if (prevPlanVal && state.exercises.some((e) => e.id === prevPlanVal)) {
    el("planExerciseSelect").value = prevPlanVal;
  }
  if (prevLogVal && state.exercises.some((e) => e.id === prevLogVal)) {
    el("logExerciseSelect").value = prevLogVal;
  }
  if (prevHistVal && state.exercises.some((e) => e.id === prevHistVal)) {
    el("historyFilterSelect").value = prevHistVal;
  }
}

function renderExercisesList() {
  if (state.exercises.length === 0) {
    el("exercisesList").innerHTML = '<div class="muted">Nessun esercizio a catalogo. Aggiungine uno qui sopra.</div>';
    return;
  }

  el("exercisesList").innerHTML = state.exercises.map((ex) => `
    <div class="list-item">
      <div>
        <strong>${escapeHtml(ex.name)}</strong>
        <div>
          ${ex.muscle_group ? `<span class="badge">${escapeHtml(ex.muscle_group)}</span>` : ""}
          ${ex.sub_focus ? `<span class="badge">${escapeHtml(ex.sub_focus)}</span>` : ""}
          ${ex.equipment ? `<span class="badge">${escapeHtml(ex.equipment)}</span>` : ""}
        </div>
        ${ex.notes ? `<div class="muted" style="margin-top: 6px;">${escapeHtml(ex.notes)}</div>` : ""}
      </div>
      <button class="btn btn-danger" onclick="deleteExercise('${escapeHtml(ex.id)}')">Elimina</button>
    </div>
  `).join("");
}

async function addExercise() {
  el("exStatus").textContent = "";
  const name = el("exNameInput").value.trim();
  const muscle_group = el("exGroupInput").value;
  const sub_focus = el("exSubFocusInput").value.trim();
  const equipment = el("exEquipInput").value.trim();
  const notes = el("exNotesInput").value.trim();

  if (!name) {
    el("exStatus").textContent = "Inserisci il nome dell'esercizio.";
    return;
  }

  const { error } = await supabaseClient.from("workout_exercises").insert({
    user_id: state.user.id,
    name,
    muscle_group,
    sub_focus: sub_focus || null,
    equipment: equipment || null,
    notes: notes || null
  });

  if (error) {
    el("exStatus").textContent = `Errore: ${error.message}`;
    return;
  }

  el("exNameInput").value = "";
  el("exSubFocusInput").value = "";
  el("exEquipInput").value = "";
  el("exNotesInput").value = "";
  el("exStatus").textContent = "Esercizio salvato.";
  await loadAllData();
}

async function deleteExercise(id) {
  const { error } = await supabaseClient.from("workout_exercises").delete().eq("id", id).eq("user_id", state.user.id);
  if (error) {
    alert(`Errore eliminazione: ${error.message}`);
    return;
  }
  await loadAllData();
}

function renderPlanDays() {
  if (state.days.length === 0) {
    el("dayPills").innerHTML = '<div class="muted">Nessuna sessione creata ancora.</div>';
    el("selectedDayEditor").classList.add("hidden");
    return;
  }

  el("dayPills").innerHTML = state.days.map((day) => {
    const active = day.id === state.selectedDayId ? "active" : "";
    return `<button class="pill ${active}" onclick="selectDay('${escapeHtml(day.id)}')">${escapeHtml(day.title)}</button>`;
  }).join("");

  el("selectedDayEditor").classList.remove("hidden");
}

function selectDay(dayId) {
  state.selectedDayId = dayId;
  renderPlanDays();
  renderSelectedDayPlan();
}

async function addDay() {
  el("planStatus").textContent = "";
  const title = el("dayTitleInput").value.trim();
  const focus = el("dayFocusInput").value.trim();

  if (!title) {
    el("planStatus").textContent = "Inserisci il nome della sessione.";
    return;
  }

  const { data, error } = await supabaseClient
    .from("workout_days")
    .insert({
      user_id: state.user.id,
      title,
      focus: focus || null
    })
    .select()
    .single();

  if (error) {
    el("planStatus").textContent = `Errore: ${error.message}`;
    return;
  }

  el("dayTitleInput").value = "";
  el("dayFocusInput").value = "";
  el("planStatus").textContent = "Sessione aggiunta.";
  if (data?.id) state.selectedDayId = data.id;
  await loadAllData();
}

function renderSelectedDayPlan() {
  const day = state.days.find((d) => d.id === state.selectedDayId);
  if (!day) {
    el("selectedDayEditor").classList.add("hidden");
    return;
  }

  el("selectedDayEditor").classList.remove("hidden");
  el("selectedDayTitle").textContent = day.focus ? `${day.title} — ${day.focus}` : day.title;

  const items = state.planItems.filter((item) => item.day_id === day.id);
  if (items.length === 0) {
    el("planItemsList").innerHTML = '<div class="muted">Nessun esercizio assegnato a questa sessione.</div>';
    return;
  }

  el("planItemsList").innerHTML = items.map((item) => {
    const ex = getExerciseById(item.exercise_id);
    const exName = ex ? ex.name : "Esercizio";
    return `
      <div class="list-item">
        <div>
          <strong>${escapeHtml(exName)}</strong>
          <div>
            <span class="badge">${escapeHtml(item.target_sets)} serie</span>
            <span class="badge">${escapeHtml(item.target_reps)} reps</span>
            <span class="badge">rec ${escapeHtml(item.rest_seconds)}s</span>
          </div>
        </div>
        <button class="btn btn-danger" onclick="deletePlanItem('${escapeHtml(item.id)}')">Rimuovi</button>
      </div>
    `;
  }).join("");
}

async function addPlanItem() {
  if (!state.selectedDayId) return;
  const exercise_id = el("planExerciseSelect").value;
  const target_sets = parseInt(el("planSetsInput").value, 10) || 3;
  const target_reps = el("planRepsInput").value.trim() || "8-12";
  const rest_seconds = parseInt(el("planRestInput").value, 10) || 90;

  if (!exercise_id) {
    alert("Seleziona un esercizio.");
    return;
  }

  const currentItems = state.planItems.filter((i) => i.day_id === state.selectedDayId);
  const { error } = await supabaseClient.from("workout_plan_items").insert({
    user_id: state.user.id,
    day_id: state.selectedDayId,
    exercise_id,
    target_sets,
    target_reps,
    rest_seconds,
    sort_order: currentItems.length
  });

  if (error) {
    alert(`Errore aggiunta esercizio: ${error.message}`);
    return;
  }

  await loadAllData();
}

async function deletePlanItem(id) {
  const { error } = await supabaseClient.from("workout_plan_items").delete().eq("id", id).eq("user_id", state.user.id);
  if (error) {
    alert(`Errore rimozione: ${error.message}`);
    return;
  }
  await loadAllData();
}

function updateLastExerciseHint() {
  const exId = el("logExerciseSelect").value;
  if (!exId) {
    el("lastExerciseHint").textContent = "";
    return;
  }
  const prev = state.logs.find((l) => l.exercise_id === exId);
  if (!prev) {
    el("lastExerciseHint").textContent = "Nessuna registrazione precedente per questo esercizio.";
    return;
  }
  el("lastExerciseHint").textContent =
    `Ultima volta (${formatDateIT(prev.log_date)}): ${prev.weight_kg} kg × ${prev.reps} reps (Serie #${prev.set_number})`;
}

async function saveLog() {
  el("logStatus").textContent = "";
  const log_date = el("logDateInput").value || todayISO();
  const exercise_id = el("logExerciseSelect").value;
  const set_number = parseInt(el("logSetInput").value, 10) || 1;
  const weight_kg = parseFloat(el("logWeightInput").value);
  const reps = parseInt(el("logRepsInput").value, 10);
  const notes = el("logNotesInput").value.trim();

  if (!exercise_id) {
    el("logStatus").textContent = "Seleziona un esercizio.";
    return;
  }
  if (Number.isNaN(weight_kg) || Number.isNaN(reps)) {
    el("logStatus").textContent = "Inserisci carico (kg) e ripetizioni.";
    return;
  }

  const { error } = await supabaseClient.from("workout_logs").insert({
    user_id: state.user.id,
    exercise_id,
    log_date,
    set_number,
    weight_kg,
    reps,
    notes: notes || null
  });

  if (error) {
    el("logStatus").textContent = `Errore salvataggio: ${error.message}`;
    return;
  }

  el("logSetInput").value = String(set_number + 1);
  el("logNotesInput").value = "";
  el("logStatus").textContent = "Serie salvata!";
  await loadAllData();
}

async function deleteLog(id) {
  const { error } = await supabaseClient.from("workout_logs").delete().eq("id", id).eq("user_id", state.user.id);
  if (error) {
    alert(`Errore eliminazione serie: ${error.message}`);
    return;
  }
  await loadAllData();
}

function renderHistory() {
  const filterExId = el("historyFilterSelect").value;
  const filtered = filterExId
    ? state.logs.filter((l) => l.exercise_id === filterExId)
    : state.logs;

  if (filtered.length === 0) {
    el("historyList").innerHTML = '<div class="muted">Nessuna serie trovata per il filtro selezionato.</div>';
    return;
  }

  el("historyList").innerHTML = filtered.map((log) => {
    const ex = getExerciseById(log.exercise_id);
    const exName = ex ? ex.name : "Esercizio";
    return `
      <div class="list-item">
        <div>
          <strong>${escapeHtml(exName)}</strong>
          <div class="muted">${formatDateIT(log.log_date)} · Serie #${escapeHtml(log.set_number)}</div>
          <div>
            <span class="badge">${escapeHtml(log.weight_kg)} kg</span>
            <span class="badge">${escapeHtml(log.reps)} reps</span>
            ${log.notes ? `<span class="badge">${escapeHtml(log.notes)}</span>` : ""}
          </div>
        </div>
        <button class="btn btn-danger" onclick="deleteLog('${escapeHtml(log.id)}')">Elimina</button>
      </div>
    `;
  }).join("");
}

function bindEvents() {
  syncLogoAssets();
  initLinks();

  el("loginBtn").addEventListener("click", signIn);
  el("signupBtn").addEventListener("click", signUp);
  el("logoutBtn").addEventListener("click", signOut);

  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => setActiveTab(btn.dataset.tab));
  });

  el("quickGoLogBtn").addEventListener("click", () => setActiveTab("log"));
  el("addDayBtn").addEventListener("click", addDay);
  el("addPlanItemBtn").addEventListener("click", addPlanItem);
  el("addExerciseBtn").addEventListener("click", addExercise);
  el("saveLogBtn").addEventListener("click", saveLog);
  el("logExerciseSelect").addEventListener("change", updateLastExerciseHint);
  el("historyFilterSelect").addEventListener("change", renderHistory);

  supabaseClient.auth.onAuthStateChange((_event, session) => {
    handleAuthSession(session);
  });

  supabaseClient.auth.getSession().then(({ data }) => {
    handleAuthSession(data?.session || null);
  });
}

document.addEventListener("DOMContentLoaded", bindEvents);
