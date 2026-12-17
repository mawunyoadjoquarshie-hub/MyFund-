"use strict";

/*
 * MyFunds
 * This file handles the interactive parts of the dashboard:
 * transactions, totals, search/filter, spending chart, budgets and savings goals.
 * Authentication and cloud storage are powered by Supabase.
 */

(() => {
  const SUPABASE_URL = "https://gngqkkxryueyvkfktjrv.supabase.co";
  const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_dfCOnAGxJ6HggFOQ7aq82A_McXYzN13";
  const supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
  const money = new Intl.NumberFormat("en-GH", {
    style: "currency",
    currency: "GHS",
    minimumFractionDigits: 2
  });

  const $ = (selector) => document.querySelector(selector);

  const elements = {
    balance: $("#total-balance"),
    income: $("#total-income"),
    expenses: $("#total-expenses"),
    periodExpenses: $("#period-expenses"),
    chart: $("#spending-chart"),
    chartPeriod: $("#spending-period"),
    transactionList: $("#transaction-list"),
    search: $("#transaction-search"),
    filter: $("#transaction-filter"),
    budgetList: $("#budget-list"),
    savingsList: $("#savings-list"),
    modal: $("#transaction-modal"),
    form: $("#transaction-form"),
    modalTitle: $("#transaction-modal-title"),
    saveButton: $("#transaction-form button[type='submit']"),
    savingsModal: $("#savings-modal"),
    savingsForm: $("#savings-form"),
    savingsModalTitle: $("#savings-modal-title"),
    savingsSaveButton: $("#save-savings-button"),
    savingsNameField: $("#savings-name-field"),
    savingsTargetField: $("#savings-target-field"),
    savingsAmountField: $("#savings-amount-field"),
    savingsName: $("#savings-name"),
    savingsTarget: $("#savings-target"),
    savingsAmount: $("#savings-amount"),
    budgetModal: $("#budget-modal"),
    budgetModalTitle: $("#budget-modal-title"),
    manageBudgetModal: $("#manage-budgets-modal"),
    manageBudgetList: $("#manage-budgets-list"),
    budgetForm: $("#budget-form"),
    budgetCategory: $("#budget-category"),
    budgetLimit: $("#budget-limit"),
    deleteModal: $("#delete-transaction-modal"),
    deleteMessage: $("#delete-transaction-message"),
    deleteTitle: $("#delete-transaction-title"),
    deleteConfirmButton: $("#confirm-delete-transaction")
  };

  // Freeze the document while a native dialog is open. This prevents
  // mobile browsers from panning the page when the dialog enters the top layer.
  let pageScrollState = null;

  function openDialog(dialog) {
    if (!pageScrollState) {
      const body = document.body;
      pageScrollState = {
        x: window.scrollX,
        y: window.scrollY,
        position: body.style.position,
        top: body.style.top,
        left: body.style.left,
        right: body.style.right,
        width: body.style.width,
        overflow: body.style.overflow
      };

      body.style.position = "fixed";
      body.style.top = "-" + pageScrollState.y + "px";
      body.style.left = "0";
      body.style.right = "0";
      body.style.width = "100%";
      body.style.overflow = "hidden";
    }

    dialog.showModal();
    dialog.focus({ preventScroll: true });
  }

  function closeDialog(dialog) {
    if (dialog.open) dialog.close();
    if (!pageScrollState) return;

    const body = document.body;
    const saved = pageScrollState;
    body.style.position = saved.position;
    body.style.top = saved.top;
    body.style.left = saved.left;
    body.style.right = saved.right;
    body.style.width = saved.width;
    body.style.overflow = saved.overflow;
    pageScrollState = null;
    window.scrollTo(saved.x, saved.y);
  }


  // Replace native select menus with accessible, theme-matched dropdowns.
  const customSelects = new Map();

  function syncCustomSelect(select) {
    const control = customSelects.get(select);
    if (!control) return;
    const selected = select.options[select.selectedIndex];
    control.valueNode.textContent = selected ? selected.textContent.trim() : "Choose an option";
    control.trigger.classList.toggle("is-placeholder", !select.value);
    control.options.querySelectorAll("[role='option']").forEach((option) => {
      const active = option.dataset.value === select.value;
      option.setAttribute("aria-selected", String(active));
      option.classList.toggle("is-selected", active);
    });
  }

  function closeCustomSelect(control) {
    control.menu.hidden = true;
    control.trigger.setAttribute("aria-expanded", "false");
    control.root.classList.remove("is-open");
  }

  function closeAllCustomSelects(except) {
    customSelects.forEach((control) => {
      if (control !== except) closeCustomSelect(control);
    });
  }

  function enhanceSelect(select) {
    if (!select || customSelects.has(select)) return;

    const root = document.createElement("div");
    root.className = "custom-select";
    const trigger = document.createElement("button");
    trigger.type = "button";
    trigger.className = "custom-select-trigger";
    trigger.setAttribute("aria-haspopup", "listbox");
    trigger.setAttribute("aria-expanded", "false");
    trigger.setAttribute("aria-label", select.getAttribute("aria-label") || select.labels?.[0]?.textContent.trim() || "Choose an option");

    const valueNode = document.createElement("span");
    valueNode.className = "custom-select-value";
    const chevron = document.createElement("span");
    chevron.className = "custom-select-chevron";
    chevron.setAttribute("aria-hidden", "true");
    chevron.textContent = "⌄";
    trigger.append(valueNode, chevron);

    const menu = document.createElement("div");
    menu.className = "custom-select-menu";
    menu.hidden = true;
    menu.setAttribute("role", "listbox");

    const options = document.createElement("div");
    options.className = "custom-select-options";
    menu.append(options);

    const control = { root, trigger, menu, options, valueNode, select };
    customSelects.set(select, control);

    Array.from(select.options).forEach((nativeOption, index) => {
      const option = document.createElement("button");
      option.type = "button";
      option.className = "custom-select-option";
      option.setAttribute("role", "option");
      option.dataset.value = nativeOption.value;
      option.textContent = nativeOption.textContent.trim();
      option.disabled = nativeOption.disabled;
      option.addEventListener("click", () => {
        select.value = nativeOption.value;
        select.dispatchEvent(new Event("change", { bubbles: true }));
        syncCustomSelect(select);
        closeCustomSelect(control);
        trigger.focus();
      });
      options.append(option);
    });

    trigger.addEventListener("click", () => {
      const opening = menu.hidden;
      closeAllCustomSelects(control);
      menu.hidden = !opening;
      trigger.setAttribute("aria-expanded", String(opening));
      root.classList.toggle("is-open", opening);
      if (opening) {
        const selected = options.querySelector(".is-selected") || options.querySelector("[role='option']:not(:disabled)");
        selected?.scrollIntoView({ block: "nearest" });
      }
    });

    trigger.addEventListener("keydown", (event) => {
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        if (menu.hidden) trigger.click();
        const available = Array.from(options.querySelectorAll("[role='option']:not(:disabled)"));
        const current = available.findIndex((option) => option.dataset.value === select.value);
        const next = event.key === "ArrowDown"
          ? Math.min(current + 1, available.length - 1)
          : Math.max(current <= 0 ? 0 : current - 1, 0);
        available[next]?.focus();
      }
      if (event.key === "Escape" && !menu.hidden) closeCustomSelect(control);
    });

    options.addEventListener("keydown", (event) => {
      const available = Array.from(options.querySelectorAll("[role='option']:not(:disabled)"));
      const current = available.indexOf(document.activeElement);
      let next = current;
      if (event.key === "ArrowDown") next = Math.min(current + 1, available.length - 1);
      else if (event.key === "ArrowUp") next = Math.max(current - 1, 0);
      else if (event.key === "Home") next = 0;
      else if (event.key === "End") next = available.length - 1;
      else if (event.key === "Escape") {
        closeCustomSelect(control);
        trigger.focus();
        return;
      } else if (event.key === "Tab") {
        closeCustomSelect(control);
        return;
      } else return;
      event.preventDefault();
      available[next]?.focus();
    });

    select.classList.add("custom-select-native");
    select.insertAdjacentElement("afterend", root);
    root.append(trigger, menu);
    select.addEventListener("change", () => syncCustomSelect(select));
    syncCustomSelect(select);
  }

  document.querySelectorAll("select").forEach(enhanceSelect);
  document.addEventListener("click", (event) => {
    if (!event.target.closest(".custom-select")) closeAllCustomSelects();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeAllCustomSelects();
  });

  const today = new Date();
  const dateInput = $("#transaction-date");
  if (dateInput) dateInput.value = toDateInputValue(today);
  $("#footer-year").textContent = String(today.getFullYear());
  $("#current-date").textContent = today.toLocaleDateString("en-GH", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric"
  }).toUpperCase();

  function toDateInputValue(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return year + "-" + month + "-" + day;
  }

  // Replace the browser's native date popup with a themed, accessible calendar.
  function initializeDatePicker(input) {
    if (!input) return;
    const wrapper = document.createElement("div");
    wrapper.className = "myfunds-date-picker";
    wrapper.innerHTML = `
      <button class="date-picker-trigger" type="button" aria-haspopup="dialog" aria-expanded="false">
        <span class="date-picker-value"></span><span class="date-picker-trigger-icon" aria-hidden="true">▦</span>
      </button>
      <div class="date-picker-popover" role="dialog" aria-label="Choose transaction date" hidden>
        <div class="date-picker-heading">
          <button class="date-picker-nav" type="button" data-date-nav="-1" aria-label="Previous month">‹</button>
          <strong class="date-picker-month"></strong>
          <button class="date-picker-nav" type="button" data-date-nav="1" aria-label="Next month">›</button>
        </div>
        <div class="date-picker-weekdays" aria-hidden="true">
          <span>Su</span><span>Mo</span><span>Tu</span><span>We</span><span>Th</span><span>Fr</span><span>Sa</span>
        </div>
        <div class="date-picker-days"></div>
        <div class="date-picker-footer">
          <button class="date-picker-today" type="button">Today</button>
          <button class="date-picker-clear" type="button">Close</button>
        </div>
      </div>`;
    input.classList.add("date-picker-native");
    input.insertAdjacentElement("afterend", wrapper);

    const trigger = wrapper.querySelector(".date-picker-trigger");
    const value = wrapper.querySelector(".date-picker-value");
    const popover = wrapper.querySelector(".date-picker-popover");
    const monthLabel = wrapper.querySelector(".date-picker-month");
    const days = wrapper.querySelector(".date-picker-days");
    let visibleMonth = new Date();

    function selectedDate() {
      if (!input.value) return null;
      const parts = input.value.split("-").map(Number);
      return new Date(parts[0], parts[1] - 1, parts[2]);
    }

    function syncLabel() {
      const selected = selectedDate();
      value.textContent = selected
        ? selected.toLocaleDateString("en-GH", { day: "numeric", month: "long", year: "numeric" })
        : "Choose a date";
      trigger.setAttribute("aria-label", selected ? "Selected date: " + value.textContent : "Choose a date");
    }

    function renderCalendar() {
      const year = visibleMonth.getFullYear();
      const month = visibleMonth.getMonth();
      monthLabel.textContent = visibleMonth.toLocaleDateString("en", { month: "long", year: "numeric" });
      days.replaceChildren();
      const firstWeekday = new Date(year, month, 1).getDay();
      const monthLength = new Date(year, month + 1, 0).getDate();
      const previousLength = new Date(year, month, 0).getDate();
      const selected = selectedDate();
      const today = new Date();
      today.setHours(0, 0, 0, 0);

      for (let index = 0; index < 42; index++) {
        let dayNumber = index - firstWeekday + 1;
        let dayDate;
        let outside = false;
        if (dayNumber < 1) {
          dayNumber = previousLength + dayNumber;
          dayDate = new Date(year, month - 1, dayNumber);
          outside = true;
        } else if (dayNumber > monthLength) {
          dayNumber -= monthLength;
          dayDate = new Date(year, month + 1, dayNumber);
          outside = true;
        } else {
          dayDate = new Date(year, month, dayNumber);
        }

        const button = document.createElement("button");
        button.type = "button";
        button.className = "date-picker-day";
        button.textContent = String(dayNumber);
        button.setAttribute("aria-label", dayDate.toLocaleDateString("en-GH", {
          weekday: "long", day: "numeric", month: "long", year: "numeric"
        }));
        if (outside) button.classList.add("is-outside");
        if (dayDate.getTime() === today.getTime()) button.classList.add("is-today");
        if (selected && dayDate.getFullYear() === selected.getFullYear() &&
            dayDate.getMonth() === selected.getMonth() &&
            dayDate.getDate() === selected.getDate()) {
          button.classList.add("is-selected");
          button.setAttribute("aria-pressed", "true");
        }
        button.addEventListener("click", () => {
          input.value = toDateInputValue(dayDate);
          input.dispatchEvent(new Event("input", { bubbles: true }));
          input.dispatchEvent(new Event("change", { bubbles: true }));
          syncLabel();
          closeCalendar();
          trigger.focus();
        });
        days.append(button);
      }
    }

    function openCalendar() {
      const selected = selectedDate();
      const focusDate = selected || new Date();
      visibleMonth = new Date(focusDate.getFullYear(), focusDate.getMonth(), 1);
      renderCalendar();
      popover.hidden = false;
      trigger.setAttribute("aria-expanded", "true");
    }

    function closeCalendar() {
      popover.hidden = true;
      trigger.setAttribute("aria-expanded", "false");
    }

    trigger.addEventListener("click", () => {
      if (popover.hidden) openCalendar();
      else closeCalendar();
    });
    wrapper.querySelectorAll("[data-date-nav]").forEach((button) => {
      button.addEventListener("click", () => {
        visibleMonth.setMonth(visibleMonth.getMonth() + Number(button.dataset.dateNav));
        renderCalendar();
      });
    });
    wrapper.querySelector(".date-picker-today").addEventListener("click", () => {
      input.value = toDateInputValue(new Date());
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.dispatchEvent(new Event("change", { bubbles: true }));
      syncLabel();
      closeCalendar();
    });
    wrapper.querySelector(".date-picker-clear").addEventListener("click", closeCalendar);
    input.addEventListener("change", syncLabel);
    document.addEventListener("click", (event) => {
      if (!wrapper.contains(event.target)) closeCalendar();
    });
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && !popover.hidden) closeCalendar();
    });
    syncLabel();
    return { sync: syncLabel };
  }

  const transactionDatePicker = initializeDatePicker(dateInput);

  function makeId() {
    return window.crypto && typeof window.crypto.randomUUID === "function"
      ? window.crypto.randomUUID()
      : String(Date.now()) + "-" + Math.random().toString(16).slice(2);
  }

  function emptyData() {
    return { transactions: [], budgets: [], goals: [] };
  }

  function normalizeData(saved) {
    if (!saved || typeof saved !== "object") return emptyData();
    return {
      transactions: Array.isArray(saved.transactions) ? saved.transactions : [],
      budgets: Array.isArray(saved.budgets) ? saved.budgets : [],
      goals: Array.isArray(saved.goals) ? saved.goals : []
    };
  }

  let data = emptyData();
  let currentUser = null;
  let loadedUserId = null;
  let isGuest = false;
  let pendingGuestTransfer = null;
  const GUEST_STORAGE_KEY = "myfunds_guest_data";
  let authMode = "signin";
  let saveQueue = Promise.resolve();
  let editingTransactionId = null;
  let activeSavingsGoalId = null;
  let pendingDeleteTransactionId = null;
  let pendingDeleteGoalId = null;
  let pendingDeleteBudgetId = null;
  let editingBudgetId = null;

  function showAuthMessage(message, isError) {
    const node = $("#auth-message");
    if (!node) return;
    node.textContent = message || "";
    node.classList.toggle("is-error", Boolean(isError));
  }

  function showAppNotice(message, isError) {
    const node = $("#app-notice");
    if (!node) return;
    node.textContent = message || "";
    node.classList.toggle("is-error", Boolean(isError));
    node.hidden = !message;
  }

  function saveData() {
    if (isGuest) {
      try {
        localStorage.setItem(GUEST_STORAGE_KEY, JSON.stringify(data));
        showAppNotice("Changes saved on this browser.", false);
        window.setTimeout(() => showAppNotice(""), 2400);
      } catch (error) {
        console.error("MyFunds guest save error:", error);
        showAppNotice("Could not save on this browser. Check available storage.", true);
      }
      return;
    }
    if (!currentUser) return;
    const userId = currentUser.id;
    const snapshot = JSON.parse(JSON.stringify(data));
    saveQueue = saveQueue.then(async () => {
      const { error } = await supabase
        .from("user_data")
        .upsert({
          user_id: userId,
          data: snapshot,
          updated_at: new Date().toISOString()
        }, { onConflict: "user_id" });
      if (error) {
        console.error("MyFunds cloud save error:", error);
        showAppNotice("Your changes could not sync. Check your connection and try again.", true);
      } else {
        showAppNotice("All changes saved to your account.", false);
        window.setTimeout(() => showAppNotice(""), 2400);
      }
    }).catch((error) => {
      console.error("MyFunds cloud save error:", error);
      showAppNotice("Your changes could not sync. Please try again.", true);
    });
  }

  function setAuthMode(mode) {
    authMode = mode;
    const isSignup = mode === "signup";
    $("#auth-name-field").hidden = !isSignup;
    $("#auth-name").required = isSignup;
    $("#auth-password").autocomplete = isSignup ? "new-password" : "current-password";
    $("#auth-kicker").textContent = isSignup ? "START YOUR MONEY JOURNEY" : "YOUR MONEY, IN ONE PLACE";
    $("#auth-title").textContent = isSignup ? "Create your account" : "Welcome back";
    $("#auth-subtitle").textContent = isSignup
      ? "Create an account to keep your budgets and records safely synced."
      : "Sign in to access your personal money dashboard.";
    $("#auth-submit").textContent = isSignup ? "Create account" : "Sign in";
    $("#forgot-password").hidden = isSignup;
    $("#auth-switch-label").textContent = isSignup ? "Already have an account?" : "New to MyFunds?";
    $("#auth-switch").textContent = isSignup ? "Sign in" : "Create an account";
    showAuthMessage("");
  }

  function showSignedOut() {
    currentUser = null;
    loadedUserId = null;
    isGuest = false;
    $("#auth-screen").hidden = false;
    $(".app-shell").hidden = true;
    setAuthMode("signin");
  }

  async function loadAccountData(user) {
    currentUser = user;
    isGuest = false;
    $("#auth-screen").hidden = true;
    $(".app-shell").hidden = false;
    const displayName = user.user_metadata?.full_name || user.email?.split("@")[0] || "MyFunds user";
    $("#profile-name").textContent = displayName;
    $("#profile-email").textContent = user.email || "Personal workspace";
    $("#profile-avatar").textContent = displayName.trim().charAt(0).toUpperCase() || "M";
    $("#sign-out").textContent = "Sign out";
    $("#guest-create-account").hidden = true;
    $("#dashboard-greeting").innerHTML = "Good day, " + escapeHtml(displayName) + ' <span aria-hidden="true">✦</span>';

    if (loadedUserId === user.id) return;
    loadedUserId = user.id;
    showAppNotice("Loading your saved data…", false);
    const { data: row, error } = await supabase
      .from("user_data")
      .select("data")
      .eq("user_id", user.id)
      .maybeSingle();

    if (error) {
      console.error("MyFunds cloud load error:", error);
      showAppNotice("We couldn't load your cloud data. Check that the database setup is complete, then refresh.", true);
      return;
    }

    data = normalizeData(row?.data);
    renderAll();
    showAppNotice("");
  }

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, (character) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[character]);
  }

  function enterGuestMode() {
    currentUser = null;
    loadedUserId = null;
    isGuest = true;
    try {
      const saved = localStorage.getItem(GUEST_STORAGE_KEY);
      data = saved ? normalizeData(JSON.parse(saved)) : emptyData();
    } catch (error) {
      console.error("MyFunds guest data could not be read:", error);
      data = emptyData();
      showAppNotice("Saved guest data could not be read. Starting with an empty workspace.", true);
    }
    $("#auth-screen").hidden = true;
    $(".app-shell").hidden = false;
    const guestName = "Guest";
    $("#profile-name").textContent = guestName;
    $("#profile-email").textContent = "Saved on this browser";
    $("#profile-avatar").textContent = "G";
    $("#dashboard-greeting").innerHTML = "Good day, Guest <span aria-hidden=\"true\">✦</span>";
    $("#sign-out").textContent = "Exit guest";
    $("#guest-create-account").hidden = false;
    renderAll();
    showAppNotice("Guest mode is active. Your data is saved on this browser.", false);
    window.setTimeout(() => showAppNotice(""), 3500);
  }

  async function initializeAuth() {
    const { data: sessionData, error } = await supabase.auth.getSession();
    if (error) {
      showSignedOut();
      showAuthMessage("Unable to check your session. Please refresh and try again.", true);
      return;
    }
    if (sessionData.session) {
      await loadAccountData(sessionData.session.user);
    } else {
      showSignedOut();
    }

    supabase.auth.onAuthStateChange((event, session) => {
      if (session?.user) {
        if (loadedUserId !== session.user.id) {
          window.setTimeout(() => loadAccountData(session.user), 0);
        }
      } else if (event === "SIGNED_OUT") {
        data = emptyData();
        showSignedOut();
        renderAll();
      }
    });
  }

  $("#continue-guest").addEventListener("click", enterGuestMode);

  $("#auth-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    if (!form.reportValidity()) return;
    const email = $("#auth-email").value.trim();
    const password = $("#auth-password").value;
    const button = $("#auth-submit");
    const guestDataToTransfer = authMode === "signup"
      ? (pendingGuestTransfer || (isGuest ? JSON.parse(JSON.stringify(data)) : null))
      : null;
    button.disabled = true;
    showAuthMessage(authMode === "signup" ? "Creating your account…" : "Signing you in…");

    try {
      if (authMode === "signup") {
        const fullName = $("#auth-name").value.trim();
        const { data: result, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: { full_name: fullName },
            emailRedirectTo: window.location.origin + window.location.pathname
          }
        });
        if (error) throw error;
        if (result.session) {
          showAuthMessage("Account created. Opening your dashboard…");
          await loadAccountData(result.user);
          if (guestDataToTransfer) {
            data = normalizeData(guestDataToTransfer);
            renderAll();
            saveData();
            pendingGuestTransfer = null;
            try { localStorage.removeItem(GUEST_STORAGE_KEY); } catch (storageError) {
              console.warn("Could not clear transferred guest data:", storageError);
            }
            showAppNotice("Guest data transferred to your new account.", false);
          }
        } else {
          showAuthMessage("Account created! Check your email and confirm your address before signing in.");
        }
      } else {
        const { data: result, error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        await loadAccountData(result.user);
      }
    } catch (error) {
      showAuthMessage(error.message || "Something went wrong. Please try again.", true);
    } finally {
      button.disabled = false;
    }
  });

  $("#auth-switch").addEventListener("click", () => {
    setAuthMode(authMode === "signup" ? "signin" : "signup");
  });

  $("#forgot-password").addEventListener("click", async () => {
    const email = $("#auth-email").value.trim();
    if (!email) {
      showAuthMessage("Enter your email address first, then choose Forgot password.", true);
      $("#auth-email").focus();
      return;
    }
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: window.location.origin + window.location.pathname
    });
    showAuthMessage(error ? error.message : "If an account exists for that email, a password reset link has been sent.", Boolean(error));
  });

  $("#guest-create-account").addEventListener("click", () => {
    pendingGuestTransfer = JSON.parse(JSON.stringify(data));
    isGuest = false;
    showSignedOut();
    setAuthMode("signup");
    showAuthMessage("Create an account to sync your guest data across devices.");
  });

  $("#sign-out").addEventListener("click", async () => {
    if (isGuest) {
      isGuest = false;
      data = emptyData();
      showSignedOut();
      renderAll();
      return;
    }
    const { error } = await supabase.auth.signOut();
    if (error) showAppNotice(error.message, true);
  });

  async function handlePasswordRecovery() {
    const { data: sessionData } = await supabase.auth.getSession();
    if (window.location.hash.includes("type=recovery") && sessionData.session) {
      const newPassword = window.prompt("Enter your new password (at least 8 characters):");
      if (newPassword && newPassword.length >= 8) {
        const { error } = await supabase.auth.updateUser({ password: newPassword });
        if (error) showAuthMessage(error.message, true);
        else showAuthMessage("Password updated. You can continue using MyFunds.");
      }
    }
  }

  function formatMoney(amount) {
    return money.format(Number(amount) || 0);
  }

  function parseDate(dateString) {
    const parts = String(dateString || "").split("-").map(Number);
    if (parts.length !== 3 || parts.some(Number.isNaN)) return new Date(0);
    return new Date(parts[0], parts[1] - 1, parts[2]);
  }

  function isInSelectedPeriod(dateString, period) {
    const date = parseDate(dateString);
    const now = new Date();
    if (period === "year") return date.getFullYear() === now.getFullYear();
    if (period === "week") {
      const start = new Date(now);
      const day = (start.getDay() + 6) % 7;
      start.setDate(start.getDate() - day);
      start.setHours(0, 0, 0, 0);
      const end = new Date(start);
      end.setDate(start.getDate() + 7);
      return date >= start && date < end;
    }
    return date.getFullYear() === now.getFullYear() &&
      date.getMonth() === now.getMonth();
  }

  function renderSummary() {
    const income = data.transactions
      .filter((item) => item.type === "income")
      .reduce((sum, item) => sum + Number(item.amount), 0);
    const expenses = data.transactions
      .filter((item) => item.type === "expense")
      .reduce((sum, item) => sum + Number(item.amount), 0);

    elements.balance.textContent = formatMoney(income - expenses);
    elements.income.textContent = formatMoney(income);
    elements.expenses.textContent = formatMoney(expenses);

    const period = elements.chartPeriod.value;
    const periodTotal = data.transactions
      .filter((item) => item.type === "expense" &&
        isInSelectedPeriod(item.date, period))
      .reduce((sum, item) => sum + Number(item.amount), 0);
    elements.periodExpenses.textContent = formatMoney(periodTotal);
  }

  function renderTransactions() {
    const query = elements.search.value.trim().toLowerCase();
    const filter = elements.filter.value;
    const items = [...data.transactions]
      .filter((item) => filter === "all" || item.type === filter)
      .filter((item) => {
        const searchable = [item.title, item.category, item.date, item.type]
          .join(" ").toLowerCase();
        return searchable.includes(query);
      })
      .sort((a, b) => parseDate(b.date) - parseDate(a.date));

    elements.transactionList.replaceChildren();

    if (items.length === 0) {
      const row = document.createElement("tr");
      row.className = "empty-table-row";
      const cell = document.createElement("td");
      cell.colSpan = 5;
      const empty = document.createElement("div");
      empty.className = "table-empty";
      const symbol = document.createElement("span");
      symbol.setAttribute("aria-hidden", "true");
      symbol.textContent = "↕";
      const heading = document.createElement("strong");
      heading.textContent = data.transactions.length
        ? "No matching transactions"
        : "No transactions yet";
      const paragraph = document.createElement("p");
      paragraph.textContent = data.transactions.length
        ? "Try a different search or filter."
        : "Your income and expenses will show up here.";
      empty.append(symbol, heading, paragraph);
      if (!data.transactions.length) {
        const add = document.createElement("button");
        add.type = "button";
        add.className = "text-link-button";
        add.textContent = "Add your first transaction →";
        add.addEventListener("click", openTransactionModal);
        empty.append(add);
      }
      cell.append(empty);
      row.append(cell);
      elements.transactionList.append(row);
      return;
    }

    items.forEach((item) => {
      const row = document.createElement("tr");

      const descriptionCell = document.createElement("td");
      const descriptionWrap = document.createElement("div");
      descriptionWrap.className = "transaction-description";
      const marker = document.createElement("span");
      marker.className = "transaction-marker " + item.type;
      marker.textContent = item.type === "income" ? "↓" : "↑";
      marker.setAttribute("aria-hidden", "true");
      const title = document.createElement("strong");
      title.textContent = item.title;
      descriptionWrap.append(marker, title);
      descriptionCell.append(descriptionWrap);

      const categoryCell = document.createElement("td");
      categoryCell.textContent = item.category;

      const dateCell = document.createElement("td");
      dateCell.textContent = parseDate(item.date).toLocaleDateString("en-GH", {
        day: "numeric", month: "short", year: "numeric"
      });

      const amountCell = document.createElement("td");
      amountCell.className = item.type === "income" ? "amount-income" : "amount-expense";
      amountCell.textContent = (item.type === "income" ? "+" : "−") +
        formatMoney(item.amount);

      const actionsCell = document.createElement("td");
      actionsCell.className = "transaction-actions";
      const editButton = document.createElement("button");
      editButton.type = "button";
      editButton.className = "small-action";
      editButton.textContent = "Edit";
      editButton.setAttribute("aria-label", "Edit " + item.title);
      editButton.addEventListener("click", () => editTransaction(item.id));
      const deleteButton = document.createElement("button");
      deleteButton.type = "button";
      deleteButton.className = "small-action danger";
      deleteButton.textContent = "Delete";
      deleteButton.setAttribute("aria-label", "Delete " + item.title);
      deleteButton.addEventListener("click", () => deleteTransaction(item.id));
      actionsCell.append(editButton, deleteButton);

      row.append(descriptionCell, categoryCell, dateCell, amountCell, actionsCell);
      elements.transactionList.append(row);
    });
  }

  function renderChart() {
    const period = elements.chartPeriod.value;
    const expenses = data.transactions.filter((item) =>
      item.type === "expense" && isInSelectedPeriod(item.date, period)
    );
    const grouped = new Map();

    expenses.forEach((item) => {
      const date = parseDate(item.date);
      let key;
      if (period === "year") {
        key = date.toLocaleDateString("en", { month: "short" });
      } else if (period === "month") {
        key = String(date.getDate());
      } else {
        key = date.toLocaleDateString("en", { weekday: "short" });
      }
      grouped.set(key, (grouped.get(key) || 0) + Number(item.amount));
    });

    const entries = [...grouped.entries()];
    elements.chart.replaceChildren();

    const grid = document.createElement("div");
    grid.className = "chart-grid-lines";
    grid.setAttribute("aria-hidden", "true");
    for (let i = 0; i < 4; i++) grid.append(document.createElement("span"));
    elements.chart.append(grid);

    if (!entries.length) {
      const empty = document.createElement("div");
      empty.className = "empty-chart";
      const icon = document.createElement("span");
      icon.className = "empty-chart-icon";
      icon.textContent = "▥";
      icon.setAttribute("aria-hidden", "true");
      const message = document.createElement("p");
      message.textContent = "Your spending chart will appear here";
      const hint = document.createElement("span");
      hint.textContent = "Add a few expenses to see your activity.";
      empty.append(icon, message, hint);
      elements.chart.append(empty);
      elements.chart.setAttribute("aria-label", "No expenses in this period.");
      return;
    }

    const max = Math.max(...entries.map((entry) => entry[1]), 1);
    const bars = document.createElement("div");
    bars.className = "chart-bars";
    entries.forEach(([label, amount]) => {
      const item = document.createElement("div");
      item.className = "chart-bar-item";
      const bar = document.createElement("div");
      bar.className = "chart-bar";
      bar.style.height = Math.max(4, (amount / max) * 100) + "%";
      bar.title = label + ": " + formatMoney(amount);
      bar.setAttribute("aria-label", label + ": " + formatMoney(amount));
      const caption = document.createElement("span");
      caption.textContent = label;
      item.append(bar, caption);
      bars.append(item);
    });
    elements.chart.append(bars);
    elements.chart.setAttribute("aria-label",
      "Spending chart with " + entries.length + " time periods.");
  }

  function renderBudgets() {
    elements.budgetList.replaceChildren();
    if (!data.budgets.length) {
      const empty = document.createElement("div");
      empty.className = "budget-empty";
      const icon = document.createElement("div");
      icon.className = "empty-state-icon";
      icon.textContent = "▤";
      const title = document.createElement("strong");
      title.textContent = "No budgets set yet";
      const copy = document.createElement("p");
      copy.textContent = "Create category limits to keep your spending on track.";
      const button = document.createElement("button");
      button.type = "button";
      button.className = "button button-secondary";
      button.textContent = "＋ Create a budget";
      button.addEventListener("click", createBudget);
      empty.append(icon, title, copy, button);
      elements.budgetList.append(empty);
      return;
    }

    data.budgets.forEach((budget) => {
      const spent = data.transactions
        .filter((item) => item.type === "expense" &&
          item.category === budget.category &&
          isInSelectedPeriod(item.date, "month"))
        .reduce((sum, item) => sum + Number(item.amount), 0);
      const percent = Math.min(100, (spent / budget.limit) * 100);
      const wrapper = document.createElement("div");
      wrapper.className = "budget-item";
      const top = document.createElement("div");
      top.className = "budget-item-top";
      const name = document.createElement("strong");
      name.textContent = budget.category;
      const amount = document.createElement("span");
      amount.textContent = formatMoney(spent) + " / " + formatMoney(budget.limit);
      top.append(name, amount);
      const track = document.createElement("div");
      track.className = "progress-track";
      const fill = document.createElement("div");
      fill.className = "progress-fill";
      fill.style.width = percent + "%";
      if (percent >= 100) fill.classList.add("over-budget");
      track.append(fill);
      const bottom = document.createElement("div");
      bottom.className = "budget-item-bottom";
      const remaining = document.createElement("span");
      remaining.textContent = spent > budget.limit
        ? formatMoney(spent - budget.limit) + " over limit"
        : formatMoney(budget.limit - spent) + " remaining";
      const edit = document.createElement("button");
      edit.type = "button";
      edit.className = "small-action";
      edit.textContent = "Edit";
      edit.addEventListener("click", () => editBudget(budget.id));
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "small-action";
      remove.textContent = "Remove";
      remove.addEventListener("click", () => deleteBudget(budget.id));
      const actions = document.createElement("span");
      actions.className = "budget-actions";
      actions.append(edit, remove);
      bottom.append(remaining, actions);
      wrapper.append(top, track, bottom);
      elements.budgetList.append(wrapper);
    });
  }

  function renderSavings() {
    elements.savingsList.replaceChildren();
    if (!data.goals.length) {
      const empty = document.createElement("div");
      empty.className = "savings-empty";
      const icon = document.createElement("span");
      icon.className = "savings-illustration";
      icon.textContent = "◎";
      icon.setAttribute("aria-hidden", "true");
      const copy = document.createElement("div");
      const title = document.createElement("strong");
      title.textContent = "Give your savings a purpose";
      const paragraph = document.createElement("p");
      paragraph.textContent = "Set a target for something important and track your progress along the way.";
      copy.append(title, paragraph);
      empty.append(icon, copy);
      elements.savingsList.append(empty);
      return;
    }

    data.goals.forEach((goal) => {
      const percent = Math.min(100, (goal.saved / goal.target) * 100);
      const card = document.createElement("article");
      card.className = "savings-goal";
      const heading = document.createElement("div");
      heading.className = "savings-goal-heading";
      const title = document.createElement("strong");
      title.textContent = goal.name;
      const amount = document.createElement("span");
      amount.textContent = formatMoney(goal.saved) + " of " + formatMoney(goal.target);
      heading.append(title, amount);
      const track = document.createElement("div");
      track.className = "progress-track";
      const fill = document.createElement("div");
      fill.className = "progress-fill";
      fill.style.width = percent + "%";
      track.append(fill);
      const footer = document.createElement("div");
      footer.className = "savings-goal-footer";
      const progress = document.createElement("span");
      progress.textContent = Math.round(percent) + "% saved";
      const actions = document.createElement("div");
      actions.className = "goal-actions";
      const add = document.createElement("button");
      add.type = "button";
      add.className = "small-action";
      add.textContent = "Add savings";
      add.addEventListener("click", () => addToGoal(goal.id));
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "small-action danger";
      remove.textContent = "Remove";
      remove.addEventListener("click", () => deleteSavingsGoal(goal.id));
      actions.append(add, remove);
      footer.append(progress, actions);
      card.append(heading, track, footer);
      elements.savingsList.append(card);
    });
  }

  function renderAll() {
    renderSummary();
    renderTransactions();
    renderChart();
    renderBudgets();
    renderSavings();
  }

  function openTransactionModal() {
    editingTransactionId = null;
    elements.form.reset();
    dateInput.value = toDateInputValue(new Date());
    transactionDatePicker?.sync();
    elements.modalTitle.textContent = "Add transaction";
    elements.saveButton.textContent = "Save transaction";
    openDialog(elements.modal);
  }

  function closeTransactionModal() {
    closeDialog(elements.modal);
  }

  function editTransaction(id) {
    const item = data.transactions.find((entry) => entry.id === id);
    if (!item) return;
    editingTransactionId = id;
    elements.form.elements.type.value = item.type;
    elements.form.elements.title.value = item.title;
    elements.form.elements.amount.value = item.amount;
    elements.form.elements.category.value = item.category;
    syncCustomSelect(elements.form.elements.category);
    elements.form.elements.date.value = item.date;
    transactionDatePicker?.sync();
    elements.modalTitle.textContent = "Edit transaction";
    elements.saveButton.textContent = "Save changes";
    openDialog(elements.modal);
  }

  function deleteTransaction(id) {
    const item = data.transactions.find((entry) => entry.id === id);
    if (!item) return;

    pendingDeleteTransactionId = id;
    pendingDeleteGoalId = null;
    pendingDeleteBudgetId = null;
    elements.deleteTitle.textContent = "Delete transaction?";
    elements.deleteConfirmButton.textContent = "Delete transaction";
    elements.deleteMessage.textContent = "Are you sure you want to delete “" + item.title + "”?";
    openDialog(elements.deleteModal);
  }

  function deleteSavingsGoal(id) {
    const goal = data.goals.find((entry) => entry.id === id);
    if (!goal) return;

    pendingDeleteTransactionId = null;
    pendingDeleteGoalId = id;
    pendingDeleteBudgetId = null;
    elements.deleteTitle.textContent = "Delete savings goal?";
    elements.deleteConfirmButton.textContent = "Delete goal";
    elements.deleteMessage.textContent = "Are you sure you want to delete “" + goal.name + "”?";
    openDialog(elements.deleteModal);
  }

  function deleteBudget(id) {
    const budget = data.budgets.find((entry) => entry.id === id);
    if (!budget) return;

    pendingDeleteTransactionId = null;
    pendingDeleteGoalId = null;
    pendingDeleteBudgetId = id;
    elements.deleteTitle.textContent = "Delete budget?";
    elements.deleteConfirmButton.textContent = "Delete budget";
    elements.deleteMessage.textContent = "Are you sure you want to remove the " + budget.category + " budget?";
    openDialog(elements.deleteModal);
  }

  function closeDeleteTransactionModal() {
    pendingDeleteTransactionId = null;
    pendingDeleteGoalId = null;
    pendingDeleteBudgetId = null;
    closeDialog(elements.deleteModal);
  }

  function confirmDeleteTransaction() {
    if (pendingDeleteGoalId) {
      data.goals = data.goals.filter((entry) => entry.id !== pendingDeleteGoalId);
    } else if (pendingDeleteBudgetId) {
      data.budgets = data.budgets.filter((entry) => entry.id !== pendingDeleteBudgetId);
    } else if (pendingDeleteTransactionId) {
      data.transactions = data.transactions.filter(
        (entry) => entry.id !== pendingDeleteTransactionId
      );
    } else {
      return;
    }

    pendingDeleteTransactionId = null;
    pendingDeleteGoalId = null;
    pendingDeleteBudgetId = null;
    closeDialog(elements.deleteModal);
    saveData();
    renderAll();
  }

  elements.form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!elements.form.reportValidity()) return;
    const formData = new FormData(elements.form);
    const amount = Number(formData.get("amount"));
    if (!Number.isFinite(amount) || amount <= 0) {
      alert("Enter an amount greater than zero.");
      return;
    }
    const transaction = {
      id: editingTransactionId || makeId(),
      type: String(formData.get("type")),
      title: String(formData.get("title")).trim(),
      amount,
      category: String(formData.get("category")),
      date: String(formData.get("date"))
    };
    if (!transaction.title || !transaction.date) return;

    if (editingTransactionId) {
      data.transactions = data.transactions.map((item) =>
        item.id === editingTransactionId ? transaction : item
      );
    } else {
      data.transactions.push(transaction);
    }
    saveData();
    closeTransactionModal();
    renderAll();
  });

  function createBudget() {
    editingBudgetId = null;
    elements.budgetForm.reset();
    elements.budgetModalTitle.textContent = "Create a budget";
    elements.budgetForm.querySelector('button[type="submit"]').textContent = "Save budget";
    openDialog(elements.budgetModal);
  }

  function editBudget(id) {
    const budget = data.budgets.find((entry) => entry.id === id);
    if (!budget) return;
    editingBudgetId = id;
    elements.budgetCategory.value = budget.category;
    elements.budgetLimit.value = String(budget.limit);
    elements.budgetModalTitle.textContent = "Edit budget";
    elements.budgetForm.querySelector('button[type="submit"]').textContent = "Save changes";
    closeManageBudgets();
    openDialog(elements.budgetModal);
    if (typeof syncCustomSelect === "function") syncCustomSelect(elements.budgetCategory);
  }

  function openManageBudgets() {
    elements.manageBudgetList.replaceChildren();
    if (!data.budgets.length) {
      const empty = document.createElement("p");
      empty.className = "budget-manage-empty";
      empty.textContent = "You haven't created any budgets yet.";
      elements.manageBudgetList.append(empty);
      const create = document.createElement("button");
      create.type = "button";
      create.className = "button button-primary";
      create.textContent = "Create a budget";
      create.addEventListener("click", () => {
        closeManageBudgets();
        createBudget();
      });
      elements.manageBudgetList.append(create);
    } else {
      data.budgets.forEach((budget) => {
        const row = document.createElement("div");
        row.className = "budget-manage-row";
        const details = document.createElement("div");
        details.className = "budget-manage-details";
        const name = document.createElement("strong");
        name.textContent = budget.category;
        const limit = document.createElement("span");
        limit.textContent = "Monthly limit · " + formatMoney(budget.limit);
        details.append(name, limit);
        const edit = document.createElement("button");
        edit.type = "button";
        edit.className = "button button-secondary";
        edit.textContent = "Edit";
        edit.addEventListener("click", () => editBudget(budget.id));
        row.append(details, edit);
        elements.manageBudgetList.append(row);
      });
    }
    openDialog(elements.manageBudgetModal);
  }

  function closeManageBudgets() {
    closeDialog(elements.manageBudgetModal);
  }

  function closeBudgetModal() {
    editingBudgetId = null;
    closeDialog(elements.budgetModal);
  }

  elements.budgetForm.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!elements.budgetForm.reportValidity()) return;

    const category = elements.budgetCategory.value;
    const limit = Number(elements.budgetLimit.value);
    if (!category || !Number.isFinite(limit) || limit <= 0) return;

    const duplicate = data.budgets.find((item) =>
      item.id !== editingBudgetId &&
      item.category.toLowerCase() === category.toLowerCase()
    );
    if (duplicate) {
      alert("A budget for this category already exists.");
      return;
    }

    if (editingBudgetId) {
      data.budgets = data.budgets.map((item) =>
        item.id === editingBudgetId ? { ...item, category, limit } : item
      );
    } else {
      data.budgets.push({ id: makeId(), category, limit });
    }

    editingBudgetId = null;
    saveData();
    closeDialog(elements.budgetModal);
    renderBudgets();
  });

  function createSavingsGoal() {
    activeSavingsGoalId = null;
    elements.savingsForm.reset();
    elements.savingsModalTitle.textContent = "Create savings goal";
    elements.savingsSaveButton.textContent = "Create goal";
    elements.savingsNameField.hidden = false;
    elements.savingsTargetField.hidden = false;
    elements.savingsAmountField.hidden = true;
    elements.savingsName.required = true;
    elements.savingsTarget.required = true;
    elements.savingsAmount.required = false;
    openDialog(elements.savingsModal);
  }

  function addToGoal(id) {
    const goal = data.goals.find((item) => item.id === id);
    if (!goal) return;
    activeSavingsGoalId = id;
    elements.savingsForm.reset();
    elements.savingsModalTitle.textContent = "Add to " + goal.name;
    elements.savingsSaveButton.textContent = "Add savings";
    elements.savingsNameField.hidden = true;
    elements.savingsTargetField.hidden = true;
    elements.savingsAmountField.hidden = false;
    elements.savingsName.required = false;
    elements.savingsTarget.required = false;
    elements.savingsAmount.required = true;
    openDialog(elements.savingsModal);
  }

  function closeSavingsModal() {
    closeDialog(elements.savingsModal);
  }

  elements.savingsForm.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!elements.savingsForm.reportValidity()) return;

    if (activeSavingsGoalId) {
      const goal = data.goals.find((item) => item.id === activeSavingsGoalId);
      const amount = Number(elements.savingsAmount.value);
      if (!goal || !Number.isFinite(amount) || amount <= 0) return;
      goal.saved += amount;
    } else {
      const name = elements.savingsName.value.trim();
      const target = Number(elements.savingsTarget.value);
      if (!name || !Number.isFinite(target) || target <= 0) return;
      data.goals.push({ id: makeId(), name, target, saved: 0 });
    }

    saveData();
    closeSavingsModal();
    renderSavings();
  });

  $("#open-transaction-modal").addEventListener("click", openTransactionModal);
  $("#empty-add-transaction").addEventListener("click", openTransactionModal);
  $("#close-transaction-modal").addEventListener("click", closeTransactionModal);
  $("#cancel-transaction").addEventListener("click", closeTransactionModal);
  $("#create-budget-button").addEventListener("click", createBudget);
  $("#close-delete-transaction").addEventListener("click", closeDeleteTransactionModal);
  $("#cancel-delete-transaction").addEventListener("click", closeDeleteTransactionModal);
  $("#confirm-delete-transaction").addEventListener("click", confirmDeleteTransaction);
  elements.deleteModal.addEventListener("click", (event) => {
    if (event.target === elements.deleteModal) closeDeleteTransactionModal();
  });
  $("#manage-budgets-button").addEventListener("click", openManageBudgets);
  $("#close-manage-budgets").addEventListener("click", closeManageBudgets);
  elements.manageBudgetModal.addEventListener("click", (event) => {
    if (event.target === elements.manageBudgetModal) closeManageBudgets();
  });
  $("#close-budget-modal").addEventListener("click", closeBudgetModal);
  $("#cancel-budget-modal").addEventListener("click", closeBudgetModal);
  elements.budgetModal.addEventListener("click", (event) => {
    if (event.target === elements.budgetModal) closeBudgetModal();
  });
  $("#create-savings-goal").addEventListener("click", createSavingsGoal);
  $("#close-savings-modal").addEventListener("click", closeSavingsModal);
  $("#cancel-savings-modal").addEventListener("click", closeSavingsModal);
  elements.savingsModal.addEventListener("click", (event) => {
    if (event.target === elements.savingsModal) closeSavingsModal();
  });
  elements.form.addEventListener("reset", () => window.setTimeout(() => syncCustomSelect(elements.form.elements.category), 0));
  elements.search.addEventListener("input", renderTransactions);
  elements.filter.addEventListener("change", renderTransactions);
  elements.chartPeriod.addEventListener("change", () => {
    renderSummary();
    renderChart();
  });

  elements.modal.addEventListener("click", (event) => {
    if (event.target === elements.modal) closeTransactionModal();
  });

  document.querySelectorAll(".nav-link").forEach((link) => {
    link.addEventListener("click", () => {
      document.querySelectorAll(".nav-link").forEach((item) => {
        item.classList.remove("active");
        item.removeAttribute("aria-current");
      });
      link.classList.add("active");
      link.setAttribute("aria-current", "page");
    });
  });

  initializeAuth();
  handlePasswordRecovery();
})();