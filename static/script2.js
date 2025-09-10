document.addEventListener("DOMContentLoaded", () => {
  const paramType = document.getElementById("param_type");
  const uomCategory = document.getElementById("uom_category");
  const eventOptions = document.getElementById("event_options");
  const eventName = document.getElementById("event_name");
  const eventCategory = document.getElementById("event_category");
  const addEventCategoryBtn = document.getElementById("add_event_category_btn");
  const selectedEventsBox = document.getElementById("selected_events");
  const paramCheckboxList = document.getElementById("param_checkbox_list");
  const selectedParamsBox = document.getElementById("selected_params");
  const generateBtn = document.getElementById("generate_btn");
  const meterNumbers = document.getElementById("meter_numbers");

  const startDatetime = document.getElementById("start_datetime");
  const endDatetime = document.getElementById("end_datetime");
  const startMonthInput = document.getElementById("start_month_input");
  const endMonthInput = document.getElementById("end_month_input");

  const startDatetimeGroup = document.getElementById("start_datetime_group");
  const endDatetimeGroup = document.getElementById("end_datetime_group");
  const startMonthGroup = document.getElementById("start_month_group");
  const endMonthGroup = document.getElementById("end_month_group");

  const intervalDefault = document.getElementById("interval_default");
  const intervalRegister = document.getElementById("interval_register");
  const intervalMonthlyRadio = document.getElementById("interval_monthly_radio");
  const monthlyOptions = document.getElementById("monthly_options");
  const monthlyInterval = document.getElementById("monthly_interval");
  const instantFrequency = document.getElementById("instant_frequency");

  const searchBox = document.getElementById("searchBox");
  const dipInput = document.getElementById("dip_input");
  const dipValue = document.getElementById("dip_value");
  const dipLabel = document.getElementById("dip_label");

  const paramDropdownBtn = document.getElementById("param_dropdown_btn");
  const paramDropdownMenu = document.getElementById("param_dropdown_menu");

  let selectedParamsPerUOM = {};
  let currentUOM = null;
  let selectedEvents = [];
  let allUOMs = [];
  let paramOrderMap = {};
  
  // Load incremental values from localStorage at the start
  let incrementalValues = JSON.parse(localStorage.getItem('incrementalValues')) || {};


  function toggleDateInputs(isMonthly) {
    startDatetimeGroup.style.display = isMonthly ? "none" : "block";
    endDatetimeGroup.style.display = isMonthly ? "none" : "block";
    startMonthGroup.style.display = isMonthly ? "block" : "none";
    endMonthGroup.style.display = isMonthly ? "block" : "none";
  }

  function setDefaultMonthlyDates() {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, "0");
    startMonthInput.value = `${year}-${month}`;
    endMonthInput.value = `${year}-${month}`;
  }

  function addRemoveAllButton() {
    if (document.getElementById("remove_all_btn")) return;

    const btn = document.createElement("button");
    btn.id = "remove_all_btn";
    btn.textContent = "Remove All";
    btn.className = "remove-btn";
    btn.style.marginBottom = "10px";
    btn.addEventListener("click", () => {
      selectedParamsBox.innerHTML = "";
      selectedParamsPerUOM = {};
      const removeBtn = document.getElementById("remove_all_btn");
      if (removeBtn) removeBtn.remove();
      
      // Re-render the full checkbox list after removing all items
      if (currentUOM && currentUOM !== "__all__") {
        fetch(`/get_param_names?param_type=${paramType.value}&uom_category=${currentUOM}`)
          .then(res => res.json())
          .then(names => {
            renderParamList(names.map(n => ({ name: n, uom: currentUOM })));
          });
      } else if (currentUOM === "__all__") {
        const fetches = allUOMs.map(uom =>
          fetch(`/get_param_names?param_type=${paramType.value}&uom_category=${uom}`)
            .then(res => res.json().then(names => ({ uom, names })))
        );

        Promise.all(fetches).then(all => {
          let allNames = [];
          all.forEach(({ uom, names }) => {
            allNames.push(...names.map(n => ({ name: n, uom })));
          });
          renderParamList(allNames);
        });
      }
    });

    selectedParamsBox.prepend(btn);
  }


  paramDropdownBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    paramDropdownMenu.style.display = paramDropdownMenu.style.display === "block" ? "none" : "block";
  });

  document.addEventListener("click", (e) => {
    if (!paramDropdownMenu.contains(e.target) && e.target !== paramDropdownBtn) {
      paramDropdownMenu.style.display = "none";
    }
  });

  dipInput.addEventListener("input", () => {
    dipValue.textContent = dipInput.value;
  });

  paramType.addEventListener("change", () => {
    const type = paramType.value;

    selectedParamsBox.innerHTML = "";
    selectedParamsPerUOM = {};
    currentUOM = null;
    uomCategory.innerHTML = `<option value="">--Select UOM Category--</option>`;
    paramCheckboxList.innerHTML = "";
    eventOptions.style.display = "none";
    eventName.innerHTML = `<option value="">--Select Event Name--</option>`;
    eventCategory.innerHTML = "";
    selectedEventsBox.innerHTML = "";
    selectedEvents = [];
    searchBox.value = "";

    intervalDefault.style.display = type.toLowerCase() === "instant" || type.toLowerCase() === "event" ? "none" : "flex";
    intervalRegister.style.display = type.toLowerCase() === "register" ? "flex" : "none";
    document.getElementById("interval_instant").style.display = type.toLowerCase() === "instant" ? "flex" : "none";

    dipLabel.textContent = type.toLowerCase() === "event" ? "Interval:" : "DIP:";
    eventOptions.style.display = type.toLowerCase() === "event" ? "flex" : "none";

    if (type) {
      fetch(`/get_uom_categories?param_type=${type}`)
        .then(res => res.json())
        .then(data => {
          allUOMs = data;
          uomCategory.innerHTML = `<option value="">--Select UOM Category--</option><option value="__all__">Select All</option>`;
          data.forEach(uom => {
            const opt = document.createElement("option");
            opt.value = uom;
            opt.textContent = uom;
            uomCategory.appendChild(opt);
          });
        });

      if (type.toLowerCase() === "event") {
        fetch("/get_event_names")
          .then(res => res.json())
          .then(names => {
            eventName.innerHTML = `<option value="">--Select Event Name--</option>`;
            names.forEach(n => {
              const opt = document.createElement("option");
              opt.value = n;
              opt.textContent = n;
              eventName.appendChild(opt);
            });
          });
      }

      generateBtn.style.display = "block";
    } else {
      generateBtn.style.display = "none";
    }
  });

  function updateIntervalInputs() {
    const checkedRadio = document.querySelector("input[name='interval']:checked");
    const isMonthly = checkedRadio?.value === "monthly";
    monthlyOptions.style.display = isMonthly ? "block" : "none";

    if (isMonthly) {
      startDatetimeGroup.style.display = "none";
      endDatetimeGroup.style.display = "none";
      startMonthGroup.style.display = "block";
      endMonthGroup.style.display = "block";
      setDefaultMonthlyDates();
    } else {
      startDatetimeGroup.style.display = "block";
      endDatetimeGroup.style.display = "block";
      startMonthGroup.style.display = "none";
      endMonthGroup.style.display = "none";
    }
  }

  document.querySelectorAll("input[name='interval']").forEach(radio => {
    radio.addEventListener("change", updateIntervalInputs);
  });

  updateIntervalInputs();


  eventName.addEventListener("change", () => {
    const name = eventName.value;
    if (!name) {
      eventCategory.innerHTML = "";
      return;
    }
    fetch(`/get_event_categories?event_name=${encodeURIComponent(name)}`)
      .then(res => res.json())
      .then(cats => {
        eventCategory.innerHTML = "";
        cats.forEach(c => {
          const opt = document.createElement("option");
          opt.value = c;
          opt.textContent = c;
          eventCategory.appendChild(opt);
        });
      });
  });

  addEventCategoryBtn.addEventListener("click", () => {
    const name = eventName.value;
    const cat = eventCategory.value;
    if (!name || !cat) return;

    let existing = selectedEvents.find(e => e.name === name);
    if (!existing) {
      existing = { name, categories: [] };
      selectedEvents.push(existing);
    }

    if (!existing.categories.includes(cat)) {
      existing.categories.push(cat);
      renderSelectedEvents();
    }
  });

  function renderSelectedEvents() {
    selectedEventsBox.innerHTML = "";
    selectedEvents.forEach(e => {
      const div = document.createElement("div");
      div.className = "event-item";
      div.innerHTML = `<strong>${e.name}:</strong> ${e.categories.join(", ")}`;

      const removeBtn = document.createElement("button");
      removeBtn.textContent = "Remove";
      removeBtn.className = "remove-btn";
      removeBtn.style.marginLeft = "10px";
      removeBtn.addEventListener("click", () => {
        selectedEvents = selectedEvents.filter(ev => ev.name !== e.name);
        renderSelectedEvents();
      });

      div.appendChild(removeBtn);
      selectedEventsBox.appendChild(div);
    });
  }

  uomCategory.addEventListener("change", () => {
    if (currentUOM) {
      const saved = [];
      selectedParamsBox.querySelectorAll(`.param-item[data-uom='${currentUOM}']`).forEach(item => {
        saved.push({
          name: item.dataset.name,
          min: item.querySelector(".min").value,
          max: item.querySelector(".max").value,
          step: item.querySelector(".step")?.value
        });
      });
      selectedParamsPerUOM[currentUOM] = saved;
    }

    currentUOM = uomCategory.value;
    if (!currentUOM) return;

    if (currentUOM === "__all__") {
      paramCheckboxList.innerHTML = "";
      const fetches = allUOMs.map(uom =>
        fetch(`/get_param_names?param_type=${paramType.value}&uom_category=${uom}`)
          .then(res => res.json().then(names => ({ uom, names })))
      );

      Promise.all(fetches).then(all => {
        let allNames = [];
        all.forEach(({ uom, names }) => {
          allNames.push(...names.map(n => ({ name: n, uom })));
        });
        renderParamList(allNames);
      });
    } else {
      fetch(`/get_param_names?param_type=${paramType.value}&uom_category=${currentUOM}`)
        .then(res => res.json())
        .then(names => {
          renderParamList(names.map(n => ({ name: n, uom: currentUOM })));
        });
    }
  });

  function renderParamList(params) {
    paramCheckboxList.innerHTML = "";
    paramOrderMap = {};

    const selectAllLabel = document.createElement("label");
    selectAllLabel.innerHTML = `<input type="checkbox" id="select_all_params"> Select All`;
    paramCheckboxList.appendChild(selectAllLabel);

    document.getElementById("select_all_params").addEventListener("change", e => {
      if (e.target.checked) {
        params.forEach(p => addToSelected(p.name, p.uom));
        paramCheckboxList.innerHTML = "";
      }
    });

    const alreadySelected = (selectedParamsPerUOM[currentUOM] || []).map(p => p.name);

    params.forEach(({ name, uom }, index) => {
      paramOrderMap[name] = index;
      if (!alreadySelected.includes(name)) {
        const label = document.createElement("label");
        label.setAttribute("data-name", name);
        label.innerHTML = `<input type="checkbox" value="${name}"> ${name}`;
        paramCheckboxList.appendChild(label);
        label.querySelector("input").addEventListener("change", e => {
          if (e.target.checked) {
            addToSelected(name, uom);
            e.target.checked = false;
            label.remove();
          }
        });
      }
    });

    renderSelected();
  }

  function addToSelected(name, uom) {
    const div = document.createElement("div");
    div.className = "param-item param-container";
    div.dataset.name = name;
    div.dataset.uom = uom;

    let stepField = "";
    if (uom.toLowerCase() === "energy") {
      stepField = `<input type="number" class="step" placeholder="Step">`;
    }

    div.innerHTML = `
      <span class="param-name">${name}</span>
      <div class="min-max-group">
        <input type="number" class="min" placeholder="Min">
        <input type="number" class="max" placeholder="Max">
        ${stepField}
      </div>
    `;

    const removeBtn = document.createElement("button");
    removeBtn.textContent = "Remove";
    removeBtn.className = "remove-btn";
    removeBtn.style.marginLeft = "10px";
    removeBtn.addEventListener("click", () => {
      reinsertCheckbox(name, uom);
      div.remove();
      if (selectedParamsBox.querySelectorAll(".param-item").length === 0) {
        const btn = document.getElementById("remove_all_btn");
        if (btn) btn.remove();
      }
    });

    div.appendChild(removeBtn);
    selectedParamsBox.appendChild(div);
    addRemoveAllButton();
  }

  function reinsertCheckbox(name, uom) {
    const label = document.createElement("label");
    label.setAttribute("data-name", name);
    label.innerHTML = `<input type="checkbox" value="${name}"> ${name}`;

    const labels = [...paramCheckboxList.querySelectorAll("label[data-name]")];
    const insertIndex = labels.findIndex(l => paramOrderMap[name] < paramOrderMap[l.getAttribute("data-name")]);
    if (insertIndex === -1) {
      paramCheckboxList.appendChild(label);
    } else {
      paramCheckboxList.insertBefore(label, labels[insertIndex]);
    }

    label.querySelector("input").addEventListener("change", e => {
      if (e.target.checked) {
        addToSelected(name, uom);
        e.target.checked = false;
        label.remove();
      }
    });
  }

  function renderSelected() {
    selectedParamsBox.innerHTML = "";
    Object.keys(selectedParamsPerUOM).forEach(uom => {
      selectedParamsPerUOM[uom].forEach(sel => {
        addToSelected(sel.name, uom);
        const last = selectedParamsBox.lastChild;
        last.querySelector(".min").value = sel.min;
        last.querySelector(".max").value = sel.max;
        if (last.querySelector(".step") && sel.step !== undefined) {
          last.querySelector(".step").value = sel.step;
        }
      });
    });
  }

  generateBtn.addEventListener("click", () => {
    // Save current parameters to the map before sending
    if (currentUOM) {
      const saved = [];
      selectedParamsBox.querySelectorAll(`.param-item[data-uom='${currentUOM}']`).forEach(item => {
        saved.push({
          name: item.dataset.name,
          min: item.querySelector(".min").value,
          max: item.querySelector(".max").value,
          step: item.querySelector(".step")?.value
        });
      });
      selectedParamsPerUOM[currentUOM] = saved;
    }

    const allParams = Object.values(selectedParamsPerUOM).flat();

    let intervalVal;
    let start, end;

    if (paramType.value.toLowerCase() === "register") {
      const checkedRadio = document.querySelector("input[name='interval']:checked");
      intervalVal = checkedRadio?.value;
      if (intervalVal === "monthly") {
        intervalVal = monthlyInterval.value === "1" ? "monthly" : monthlyInterval.value;
        start = `${startMonthInput.value}-01T00:00`;
        end = `${endMonthInput.value}-01T00:00`;
      } else {
        start = startDatetime.value;
        end = endDatetime.value;
      }
    } else if (paramType.value.toLowerCase() === "instant") {
      intervalVal = instantFrequency.value;
      start = startDatetime.value;
      end = endDatetime.value;
    } else { // "event" or any other type
      intervalVal = dipInput.value;
      start = startDatetime.value;
      end = endDatetime.value;
    }
    
    // Add incrementalValues to the payload if param_type is not 'event'
    const body = {
      meters: meterNumbers.value,
      param_type: paramType.value,
      events: selectedEvents,
      params: allParams,
      start_date: start,
      end_date: end,
      interval: intervalVal,
      incremental_values: paramType.value.toLowerCase() === "event" ? {} : incrementalValues
    };
    
    fetch("/generate_data", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body)
    })
    .then(response => {
        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }
        return response.json();
    })
    .then(data => {
        // Save the new incremental values from the server
        if (data.incremental_values) {
            incrementalValues = data.incremental_values;
            localStorage.setItem('incrementalValues', JSON.stringify(incrementalValues));
        }
        
        // Create and download the file from the response data
        const blob = new Blob([data.data], { type: 'text/plain' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = data.filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
    })
    .catch(e => {
        console.error('Error generating data:', e);
        alert('An error occurred while generating data. Check the console for details.');
    });
  });

  searchBox.addEventListener("input", () => {
    const term = searchBox.value.toLowerCase();
    paramCheckboxList.querySelectorAll("label").forEach(label => {
      const text = label.textContent.toLowerCase();
      label.style.display = text.includes(term) ? "block" : "none";
    });
  });
});
