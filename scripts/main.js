const MODULE_ID = "discord-reactive-portraits";
const speakingUsers = new Set();
let wsConnection = null;

// รองรับ FilePicker ทั้ง Foundry V12 และ V13+
const FoundryFilePicker = foundry?.applications?.apps?.FilePicker?.implementation ?? FilePicker;
const { ApplicationV2 } = foundry.applications.api;
const RECONNECT_DELAY = 5000;
let reconnectTimer = null;
const DEFAULT_OVERLAY_LAYOUT = {
  leftOffset: 20,
  bottomOffset: 90,
  imageWidth: 110,
  imageHeight: 110
};
const DEFAULT_PORTRAIT_GAP = 14;

Hooks.once("init", () => {
  game.settings.register(MODULE_ID, "wsUrl", {
    name: "Discord Bridge WebSocket URL",
    hint: "URL สำหรับเชื่อมต่อกับสคริปต์ Discord Bot (ค่าเริ่มต้น: ws://localhost:8765)",
    scope: "world",
    config: true,
    type: String,
    default: "ws://localhost:8765",
    onChange: () => {
      if (game.user.isGM) connectDiscordBridge();
    }
  });

  game.settings.register(MODULE_ID, "mappings", {
    scope: "world",
    config: false,
    type: Array,
    default: [],
    onChange: () => renderReactiveOverlay()
  });

  game.settings.register(MODULE_ID, "overlayLayout", {
    scope: "world",
    config: false,
    type: Object,
    default: { ...DEFAULT_OVERLAY_LAYOUT },
    onChange: () => applyOverlayLayout()
  });

  game.settings.registerMenu(MODULE_ID, "configMenu", {
    name: "ตั้งค่าภาพตัวละคร (Discord Reactive PNG)",
    label: "จัดการภาพ PNG และ Discord ID",
    hint: "กำหนด Discord User ID และเลือกรูปตอนเงียบ / ตอนพูด",
    icon: "fas fa-microphone",
    type: ReactiveConfigMenu,
    restricted: true
  });

  game.settings.registerMenu(MODULE_ID, "overlayLayoutMenu", {
    name: "ตำแหน่งและขนาดภาพ Discord Reactive PNG",
    label: "ปรับตำแหน่งและขนาดภาพ",
    hint: "กำหนดระยะจากขอบจอและขนาดของภาพตัวละคร",
    icon: "fas fa-up-down-left-right",
    type: OverlayLayoutMenu,
    restricted: true
  });

  game.settings.registerMenu(MODULE_ID, "portraitLayoutMenu", {
    name: "ตั้งค่าตำแหน่งและเลเยอร์แยกตามภาพ",
    label: "จัดตำแหน่ง/ขนาด/เลเยอร์รายภาพ",
    hint: "กำหนดพิกัด ขนาด และลำดับชั้นของภาพแต่ละตัว",
    icon: "fas fa-layer-group",
    type: PortraitLayoutMenu,
    restricted: true
  });
});

Hooks.once("ready", () => {
  try {
    let container = document.getElementById("discord-reactive-overlay");
    if (!container) {
      container = document.createElement("div");
      container.id = "discord-reactive-overlay";
      document.body.appendChild(container);
    }

    applyOverlayLayout();
    renderReactiveOverlay();

    game.socket.on(`module.${MODULE_ID}`, (payload) => {
      if (isSpeakingUpdate(payload)) {
        updateSpeakingState(payload.discordId, payload.speaking);
      }
    });

    if (game.user.isGM) {
      connectDiscordBridge();
    }
  } catch (err) {
    console.error(`${MODULE_ID} | เกิดข้อผิดพลาดขณะเริ่มต้นโมดูล:`, err);
  }
});

function connectDiscordBridge() {
  if (!game.user.isGM) return;

  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }

  const previousConnection = wsConnection;
  wsConnection = null;
  previousConnection?.close();

  try {
    const url = game.settings.get(MODULE_ID, "wsUrl");
    if (!url) return;

    const connection = new WebSocket(url);
    wsConnection = connection;

    connection.onopen = () => {
      console.log(`${MODULE_ID} | เชื่อมต่อ Discord Voice Bridge สำเร็จ`);
    };

    connection.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        if (isSpeakingUpdate(data)) {
          updateSpeakingState(data.discordId, data.speaking);
          game.socket.emit(`module.${MODULE_ID}`, data);
        }
      } catch (err) {
        console.error(`${MODULE_ID} | อ่านข้อมูลจาก Bridge ไม่สำเร็จ:`, err);
      }
    };

    connection.onerror = (err) => {
      console.warn(`${MODULE_ID} | ไม่สามารถเชื่อมต่อ WebSocket ได้:`, err);
    };

    connection.onclose = () => {
      if (wsConnection !== connection) return;
      wsConnection = null;
      reconnectTimer = setTimeout(() => {
        reconnectTimer = null;
        connectDiscordBridge();
      }, RECONNECT_DELAY);
    };
  } catch (err) {
    console.error(`${MODULE_ID} | WebSocket URL ไม่ถูกต้องหรือถูกบล็อก:`, err);
  }
}

function isSpeakingUpdate(payload) {
  return payload !== null
    && typeof payload === "object"
    && payload.type === "SPEAKING_UPDATE"
    && typeof payload.discordId === "string"
    && payload.discordId.trim().length > 0
    && typeof payload.speaking === "boolean";
}

function renderReactiveOverlay() {
  const container = document.getElementById("discord-reactive-overlay");
  if (!container) return;

  const mappings = game.settings.get(MODULE_ID, "mappings") || [];
  container.innerHTML = "";

  for (const item of mappings) {
    if (!item.discordId || !item.idleImg) continue;

    const isSpeaking = speakingUsers.has(item.discordId);
    const card = document.createElement("div");
    card.className = `reactive-portrait-card ${isSpeaking ? "speaking" : ""}`;
    card.dataset.discordId = item.discordId;

    if (item.portraitLayout) {
      if (isValidPortraitLayout(item.portraitLayout)) {
        applyPortraitLayout(card, item.portraitLayout);
      } else {
        console.warn(`${MODULE_ID} | ข้ามค่า layout ที่ไม่ถูกต้องสำหรับ Discord ID ${item.discordId}`);
      }
    }

    const img = document.createElement("img");
    img.src = (isSpeaking && item.talkingImg) ? item.talkingImg : item.idleImg;
    card.appendChild(img);

    if (item.name) {
      const label = document.createElement("div");
      label.className = "reactive-portrait-name";
      label.textContent = item.name;
      card.appendChild(label);
    }

    container.appendChild(card);
  }
}

function getOverlayLayout() {
  const savedLayout = game.settings.get(MODULE_ID, "overlayLayout");
  const layout = {
    ...DEFAULT_OVERLAY_LAYOUT,
    ...(savedLayout && typeof savedLayout === "object" ? savedLayout : {})
  };

  for (const key of Object.keys(DEFAULT_OVERLAY_LAYOUT)) {
    const value = layout[key];
    const minimum = key === "imageWidth" || key === "imageHeight" ? 1 : 0;
    if (!Number.isSafeInteger(value) || value < minimum) {
      console.warn(`${MODULE_ID} | ค่า ${key} ไม่ถูกต้อง ใช้ค่าเริ่มต้นแทน`);
      layout[key] = DEFAULT_OVERLAY_LAYOUT[key];
    }
  }

  return layout;
}

function isValidOverlayLayout(layout) {
  return Number.isSafeInteger(layout.leftOffset)
    && layout.leftOffset >= 0
    && Number.isSafeInteger(layout.bottomOffset)
    && layout.bottomOffset >= 0
    && Number.isSafeInteger(layout.imageWidth)
    && layout.imageWidth >= 1
    && Number.isSafeInteger(layout.imageHeight)
    && layout.imageHeight >= 1;
}

function applyOverlayLayout() {
  const container = document.getElementById("discord-reactive-overlay");
  if (!container) return;

  const layout = getOverlayLayout();
  container.style.left = `${layout.leftOffset}px`;
  container.style.bottom = `${layout.bottomOffset}px`;
  container.style.setProperty("--reactive-portrait-width", `${layout.imageWidth}px`);
  container.style.setProperty("--reactive-portrait-height", `${layout.imageHeight}px`);
  container.style.setProperty("--reactive-portrait-gap", `${DEFAULT_PORTRAIT_GAP}px`);
}

function isValidPortraitLayout(layout) {
  return layout !== null
    && typeof layout === "object"
    && Number.isSafeInteger(layout.left)
    && layout.left >= 0
    && Number.isSafeInteger(layout.bottom)
    && layout.bottom >= 0
    && Number.isSafeInteger(layout.width)
    && layout.width >= 1
    && Number.isSafeInteger(layout.height)
    && layout.height >= 1
    && Number.isSafeInteger(layout.zIndex);
}

function applyPortraitLayout(card, layout) {
  card.style.position = "fixed";
  card.style.left = `${layout.left}px`;
  card.style.bottom = `${layout.bottom}px`;
  card.style.zIndex = String(layout.zIndex);
  card.style.setProperty("--reactive-portrait-width", `${layout.width}px`);
  card.style.setProperty("--reactive-portrait-height", `${layout.height}px`);
}

function updateSpeakingState(discordId, isSpeaking) {
  if (isSpeaking) {
    speakingUsers.add(discordId);
  } else {
    speakingUsers.delete(discordId);
  }

  const mappings = game.settings.get(MODULE_ID, "mappings") || [];
  const config = mappings.find(m => m.discordId === discordId);
  const container = document.getElementById("discord-reactive-overlay");
  const card = [...(container?.querySelectorAll(".reactive-portrait-card") || [])]
    .find(element => element.dataset.discordId === discordId);

  if (!card || !config) return;

  const img = card.querySelector("img");
  if (isSpeaking) {
    card.classList.add("speaking");
    if (config.talkingImg) img.src = config.talkingImg;
  } else {
    card.classList.remove("speaking");
    img.src = config.idleImg;
  }
}

class OverlayLayoutMenu extends ApplicationV2 {
  static DEFAULT_OPTIONS = {
    id: "discord-reactive-layout-config",
    tag: "div",
    window: {
      title: "ตำแหน่งและขนาดภาพ Discord Reactive PNG",
      icon: "fas fa-up-down-left-right",
      resizable: false
    },
    position: {
      width: 420
    }
  };

  async _renderHTML() {
    const layout = getOverlayLayout();
    const wrapper = document.createElement("div");
    wrapper.className = "reactive-layout-config";
    wrapper.innerHTML = `
      <p>ปรับระยะของกลุ่มภาพจากขอบซ้ายและขอบล่างของหน้าจอ รวมถึงขนาดภาพ (พิกเซล)</p>
      <div class="reactive-layout-fields">
        <label for="reactive-left-offset">ระยะจากขอบซ้าย (px)</label>
        <input id="reactive-left-offset" type="number" min="0" step="1" required />
        <label for="reactive-bottom-offset">ระยะจากขอบล่าง (px)</label>
        <input id="reactive-bottom-offset" type="number" min="0" step="1" required />
        <label for="reactive-image-width">ความกว้างภาพ (px)</label>
        <input id="reactive-image-width" type="number" min="1" step="1" required />
        <label for="reactive-image-height">ความสูงภาพ (px)</label>
        <input id="reactive-image-height" type="number" min="1" step="1" required />
      </div>
      <div class="reactive-layout-footer">
        <button type="button" id="save-reactive-layout"><i class="fas fa-save"></i> บันทึก</button>
      </div>
    `;

    const fields = {
      leftOffset: wrapper.querySelector("#reactive-left-offset"),
      bottomOffset: wrapper.querySelector("#reactive-bottom-offset"),
      imageWidth: wrapper.querySelector("#reactive-image-width"),
      imageHeight: wrapper.querySelector("#reactive-image-height")
    };
    for (const [key, input] of Object.entries(fields)) {
      input.value = layout[key];
    }

    wrapper.querySelector("#save-reactive-layout").addEventListener("click", async (event) => {
      event.preventDefault();
      event.stopPropagation();

      const newLayout = {};
      for (const [key, input] of Object.entries(fields)) {
        newLayout[key] = input.value.trim() === "" ? NaN : Number(input.value);
      }

      if (!isValidOverlayLayout(newLayout)) {
        ui.notifications.warn("กรุณากรอกตำแหน่งเป็นจำนวนเต็มตั้งแต่ 0 และขนาดภาพเป็นจำนวนเต็มมากกว่า 0");
        return;
      }

      try {
        await game.settings.set(MODULE_ID, "overlayLayout", newLayout);
        ui.notifications.info("บันทึกตำแหน่งและขนาดภาพเรียบร้อยแล้ว");
        this.close();
      } catch (err) {
        console.error(`${MODULE_ID} | บันทึกตำแหน่งและขนาดภาพไม่สำเร็จ:`, err);
        ui.notifications.error(`บันทึกไม่สำเร็จ: ${err.message}`);
      }
    });

    return wrapper;
  }

  _replaceHTML(result, content) {
    content.replaceChildren(result);
  }
}

class PortraitLayoutMenu extends ApplicationV2 {
  static DEFAULT_OPTIONS = {
    id: "discord-reactive-portrait-layout-config",
    tag: "div",
    window: {
      title: "ตำแหน่ง ขนาด และเลเยอร์รายภาพ",
      icon: "fas fa-layer-group",
      resizable: true
    },
    position: {
      width: 720
    }
  };

  async _renderHTML() {
    const mappings = foundry.utils.deepClone(game.settings.get(MODULE_ID, "mappings") || []);
    const overlayLayout = getOverlayLayout();
    const wrapper = document.createElement("div");
    wrapper.className = "reactive-portrait-layout-config";
    wrapper.innerHTML = `
      <p>กำหนดพิกัดจากขอบซ้าย/ล่าง ขนาดภาพ และ z-index แยกแต่ละตัว ค่า z-index ที่สูงกว่าจะอยู่ด้านหน้า</p>
      <div id="reactive-portrait-layout-rows"></div>
      <div class="reactive-layout-footer">
        <button type="button" id="save-reactive-portrait-layout"><i class="fas fa-save"></i> บันทึก</button>
      </div>
    `;

    const rowsContainer = wrapper.querySelector("#reactive-portrait-layout-rows");
    if (mappings.length === 0) {
      const empty = document.createElement("p");
      empty.textContent = "ยังไม่มีภาพตัวละคร กรุณาเพิ่ม Discord ID และภาพในเมนูจัดการภาพก่อน";
      rowsContainer.appendChild(empty);
    }

    mappings.forEach((mapping, index) => {
      const isCustom = isValidPortraitLayout(mapping.portraitLayout);
      if (mapping.portraitLayout && !isCustom) {
        console.warn(`${MODULE_ID} | ข้ามค่า layout ที่ไม่ถูกต้องสำหรับ Discord ID ${mapping.discordId}`);
      }

      const autoIndex = mappings
        .slice(0, index)
        .filter(item => !isValidPortraitLayout(item.portraitLayout))
        .length;
      const defaultValues = {
        left: overlayLayout.leftOffset + autoIndex * (overlayLayout.imageWidth + DEFAULT_PORTRAIT_GAP),
        bottom: overlayLayout.bottomOffset,
        width: overlayLayout.imageWidth,
        height: overlayLayout.imageHeight,
        zIndex: 0
      };
      const values = isCustom ? mapping.portraitLayout : defaultValues;
      const row = document.createElement("section");
      row.className = "reactive-portrait-layout-row";
      row.dataset.index = String(index);

      const heading = document.createElement("h3");
      heading.textContent = mapping.name
        ? `${mapping.name} (${mapping.discordId})`
        : mapping.discordId;
      row.appendChild(heading);

      const toggleLabel = document.createElement("label");
      toggleLabel.className = "reactive-portrait-layout-toggle";
      const toggle = document.createElement("input");
      toggle.type = "checkbox";
      toggle.checked = isCustom;
      toggleLabel.append(toggle, document.createTextNode(" ใช้ตำแหน่งและขนาดเฉพาะภาพนี้"));
      row.appendChild(toggleLabel);

      const fields = document.createElement("div");
      fields.className = "reactive-portrait-layout-fields";
      const controls = {};
      const definitions = [
        { key: "left", label: "จากซ้าย (px)", min: 0 },
        { key: "bottom", label: "จากล่าง (px)", min: 0 },
        { key: "width", label: "กว้าง (px)", min: 1 },
        { key: "height", label: "สูง (px)", min: 1 },
        { key: "zIndex", label: "z-index", min: null }
      ];

      for (const definition of definitions) {
        const label = document.createElement("label");
        label.textContent = definition.label;
        const input = document.createElement("input");
        input.type = "number";
        input.step = "1";
        if (definition.min !== null) input.min = String(definition.min);
        input.value = String(values[definition.key]);
        input.disabled = !isCustom;
        input.dataset.layoutField = definition.key;
        label.appendChild(input);
        fields.appendChild(label);
        controls[definition.key] = input;
      }
      row.appendChild(fields);

      toggle.addEventListener("change", () => {
        for (const input of Object.values(controls)) {
          input.disabled = !toggle.checked;
        }
      });

      rowsContainer.appendChild(row);
    });

    wrapper.querySelector("#save-reactive-portrait-layout").addEventListener("click", async (event) => {
      event.preventDefault();
      event.stopPropagation();

      for (const row of rowsContainer.querySelectorAll(".reactive-portrait-layout-row")) {
        const index = Number(row.dataset.index);
        const mapping = mappings[index];
        const toggle = row.querySelector('input[type="checkbox"]');

        if (!toggle.checked) {
          delete mapping.portraitLayout;
          continue;
        }

        const portraitLayout = {};
        for (const input of row.querySelectorAll("[data-layout-field]")) {
          portraitLayout[input.dataset.layoutField] = input.value.trim() === "" ? NaN : Number(input.value);
        }

        if (!isValidPortraitLayout(portraitLayout)) {
          ui.notifications.warn(`ตรวจสอบตำแหน่ง ขนาด และ z-index ของ ${mapping.name || mapping.discordId}`);
          return;
        }
        mapping.portraitLayout = portraitLayout;
      }

      try {
        await game.settings.set(MODULE_ID, "mappings", mappings);
        ui.notifications.info("บันทึกตำแหน่ง ขนาด และเลเยอร์รายภาพเรียบร้อยแล้ว");
        this.close();
      } catch (err) {
        console.error(`${MODULE_ID} | บันทึก layout รายภาพไม่สำเร็จ:`, err);
        ui.notifications.error(`บันทึกไม่สำเร็จ: ${err.message}`);
      }
    });

    return wrapper;
  }

  _replaceHTML(result, content) {
    content.replaceChildren(result);
  }
}

/**
 * หน้าต่างตั้งค่าด้วย ApplicationV2 (ไม่ใช้ tag form ซ้อนกัน เพื่อป้องกันเบราว์เซอร์ Redirect URL)
 */
class ReactiveConfigMenu extends ApplicationV2 {
  static DEFAULT_OPTIONS = {
    id: "discord-reactive-config",
    tag: "div",
    window: {
      title: "ตั้งค่าภาพ Discord Reactive PNG",
      icon: "fas fa-microphone",
      resizable: true
    },
    position: {
      width: 740
    }
  };

  async _renderHTML() {
    const mappings = foundry.utils.deepClone(game.settings.get(MODULE_ID, "mappings") || []);
    if (mappings.length === 0) {
      mappings.push({ discordId: "", name: "", idleImg: "", talkingImg: "" });
    }

    const wrapper = document.createElement("div");
    wrapper.className = "reactive-config-body";
    wrapper.innerHTML = `
      <p style="margin-bottom: 10px;">
        <strong>วิธีหา Discord User ID:</strong> เปิด Discord Settings &gt; Advanced &gt; เปิด <em>Developer Mode</em> จากนั้นคลิกขวาที่ชื่อผู้เล่นแล้วเลือก <em>Copy User ID</em>
      </p>
      <div class="reactive-config-row reactive-config-header">
        <div>Discord User ID</div>
        <div>ชื่อตัวละคร</div>
        <div>ภาพตอนเงียบ (Idle PNG)</div>
        <div>ภาพตอนพูด (Talking PNG)</div>
        <div></div>
      </div>
      <div id="reactive-rows-container"></div>
      <div class="reactive-config-footer">
        <button type="button" id="add-reactive-row"><i class="fas fa-plus"></i> เพิ่มตัวละคร</button>
        <button type="button" id="save-reactive-config"><i class="fas fa-save"></i> บันทึกการตั้งค่า</button>
      </div>
    `;

    const rowsContainer = wrapper.querySelector("#reactive-rows-container");

    const addRow = (data = { discordId: "", name: "", idleImg: "", talkingImg: "" }, originalIndex = null) => {
      const row = document.createElement("div");
      row.className = "reactive-config-row reactive-data-row";
      row.dataset.originalIndex = originalIndex === null ? "" : String(originalIndex);
      const createInput = (name, placeholder, value) => {
        const input = document.createElement("input");
        input.type = "text";
        input.name = name;
        input.placeholder = placeholder;
        input.value = typeof value === "string" ? value : "";
        return input;
      };
      const createFileGroup = (name, placeholder, value) => {
        const group = document.createElement("div");
        group.className = "reactive-file-group";
        group.append(
          createInput(name, placeholder, value),
          createButton("pick-file", "เลือกไฟล์", "fas fa-file-import", { target: name })
        );
        return group;
      };

      row.append(
        createInput("discordId", "เช่น 123456789012345678", data.discordId),
        createInput("name", "ชื่อแสดงผล", data.name),
        createFileGroup("idleImg", "path/idle.png", data.idleImg),
        createFileGroup("talkingImg", "path/talk.png", data.talkingImg),
        createButton("remove-row", "ลบแถว", "fas fa-trash")
      );

      row.querySelectorAll(".pick-file").forEach(btn => {
        btn.addEventListener("click", () => {
          const targetName = btn.dataset.target;
          const input = row.querySelector(`input[name="${targetName}"]`);
          new FoundryFilePicker({
            type: "image",
            current: input.value,
            callback: (path) => { input.value = path; }
          }).render(true);
        });
      });

      row.querySelector(".remove-row").addEventListener("click", () => row.remove());
      rowsContainer.appendChild(row);
    };

    const createButton = (className, title, iconClass, dataset = {}) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = className;
      button.title = title;
      Object.assign(button.dataset, dataset);
      const icon = document.createElement("i");
      icon.className = iconClass;
      button.appendChild(icon);
      return button;
    };

    mappings.forEach((mapping, index) => addRow(mapping, index));
    wrapper.querySelector("#add-reactive-row").addEventListener("click", () => addRow());

    // จัดการปุ่มบันทึกด้วย JavaScript โดยตรง ไม่พึ่งพา Form Submit
    wrapper.querySelector("#save-reactive-config").addEventListener("click", async (event) => {
      event.preventDefault();
      event.stopPropagation();

      try {
        const rows = wrapper.querySelectorAll(".reactive-data-row");
        const newMappings = [];

        rows.forEach((row) => {
          const discordId = row.querySelector('input[name="discordId"]').value.trim();
          const name = row.querySelector('input[name="name"]').value.trim();
          const idleImg = row.querySelector('input[name="idleImg"]').value.trim();
          const talkingImg = row.querySelector('input[name="talkingImg"]').value.trim();

          if (discordId && idleImg) {
            const mapping = { discordId, name, idleImg, talkingImg };
            const originalIndex = row.dataset.originalIndex;
            if (originalIndex !== "" && mappings[Number(originalIndex)]?.portraitLayout) {
              mapping.portraitLayout = foundry.utils.deepClone(mappings[Number(originalIndex)].portraitLayout);
            }
            newMappings.push(mapping);
          }
        });

        await game.settings.set(MODULE_ID, "mappings", newMappings);
        ui.notifications.info("บันทึกการตั้งค่า Discord Reactive Portraits เรียบร้อยแล้ว");
        this.close();
      } catch (err) {
        console.error(`${MODULE_ID} | บันทึกไม่สำเร็จ:`, err);
        ui.notifications.error(`บันทึกไม่สำเร็จ: ${err.message}`);
      }
    });

    return wrapper;
  }

  _replaceHTML(result, content) {
    content.replaceChildren(result);
  }
}