const MODULE_ID = "discord-reactive-portraits";
const speakingUsers = new Set();
let wsConnection = null;

Hooks.once("init", () => {
  // เก็บ URL ของ WebSocket Bridge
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

  // เก็บข้อมูลการจับคู่ Discord User ID กับไฟล์ PNG
  game.settings.register(MODULE_ID, "mappings", {
    scope: "world",
    config: false,
    type: Array,
    default: [],
    onChange: () => renderReactiveOverlay()
  });

  // เมนูตั้งค่าภาพ PNG ในหน้า Module Settings
  game.settings.registerMenu(MODULE_ID, "configMenu", {
    name: "ตั้งค่าภาพตัวละคร (Discord Reactive PNG)",
    label: "จัดการภาพ PNG และ Discord ID",
    hint: "กำหนด Discord User ID และเลือกรูปตอนเงียบ / ตอนพูด",
    icon: "fas fa-microphone",
    type: ReactiveConfigMenu,
    restricted: true
  });
});

Hooks.once("ready", () => {
  // สร้าง Container บนหน้าจอ
  const container = document.createElement("div");
  container.id = "discord-reactive-overlay";
  document.body.appendChild(container);

  renderReactiveOverlay();

  // รับสถานะเสียงพูดที่กระจายมาจากเครื่อง GM
  game.socket.on(`module.${MODULE_ID}`, (payload) => {
    if (payload.type === "SPEAKING_UPDATE") {
      updateSpeakingState(payload.discordId, payload.speaking);
    }
  });

  // ให้เครื่อง GM เป็นตัวเชื่อมต่อกับ Discord Bot
  if (game.user.isGM) {
    connectDiscordBridge();
  }
});

/**
 * เชื่อมต่อ WebSocket ไปยังสคริปต์ Discord Bot (รันเฉพาะเครื่อง GM)
 */
function connectDiscordBridge() {
  if (wsConnection) {
    wsConnection.close();
  }

  const url = game.settings.get(MODULE_ID, "wsUrl");
  wsConnection = new WebSocket(url);

  wsConnection.onopen = () => {
    console.log(`${MODULE_ID} | เชื่อมต่อ Discord Voice Bridge สำเร็จ`);
  };

  wsConnection.onmessage = (event) => {
    try {
      const data = JSON.parse(event.data);
      if (data.type === "SPEAKING_UPDATE") {
        // อัปเดตหน้าจอ GM และส่งต่อให้ผู้เล่นทุกคน
        updateSpeakingState(data.discordId, data.speaking);
        game.socket.emit(`module.${MODULE_ID}`, data);
      }
    } catch (err) {
      console.error(`${MODULE_ID} | อ่านข้อมูลจาก Bridge ไม่สำเร็จ:`, err);
    }
  };

  wsConnection.onclose = () => {
    // ลองเชื่อมต่อใหม่ทุก 5 วินาทีหากหลุด
    setTimeout(() => {
      if (game.user.isGM) connectDiscordBridge();
    }, 5000);
  };
}

/**
 * วาดภาพ PNG ทั้งหมดลงบนหน้าจอ
 */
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

/**
 * สลับรูปภาพและแอนิเมชันเมื่อมีคนเริ่มพูดหรือหยุดพูด
 */
function updateSpeakingState(discordId, isSpeaking) {
  if (isSpeaking) {
    speakingUsers.add(discordId);
  } else {
    speakingUsers.delete(discordId);
  }

  const mappings = game.settings.get(MODULE_ID, "mappings") || [];
  const config = mappings.find(m => m.discordId === discordId);
  const card = document.querySelector(`.reactive-portrait-card[data-discord-id="${discordId}"]`);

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

/**
 * หน้าต่าง UI สำหรับให้ GM เลือกไฟล์ PNG และใส่ Discord ID
 */
class ReactiveConfigMenu extends FormApplication {
  static get defaultOptions() {
    return foundry.utils.mergeObject(super.defaultOptions, {
      id: "discord-reactive-config",
      title: "ตั้งค่าภาพ Discord Reactive PNG",
      width: 720,
      height: "auto",
      closeOnSubmit: true
    });
  }

  async _renderInner() {
    const mappings = foundry.utils.deepClone(game.settings.get(MODULE_ID, "mappings") || []);
    if (mappings.length === 0) {
      mappings.push({ discordId: "", name: "", idleImg: "", talkingImg: "" });
    }

    const form = document.createElement("form");
    form.innerHTML = `
      <p style="margin-bottom: 10px;">
        <strong>วิธีหา Discord User ID:</strong> เปิด Discord Settings &gt; Advanced &gt; เปิด <em>Developer Mode</em> จากนั้นคลิกขวาที่ชื่อผู้เล่นแล้วเลือก <em>Copy User ID</em>
      </p>
      <div class="reactive-config-row" style="font-weight: bold;">
        <div>Discord User ID</div>
        <div>ชื่อตัวละคร</div>
        <div>ภาพตอนเงียบ (Idle PNG)</div>
        <div>ภาพตอนพูด (Talking PNG)</div>
        <div></div>
      </div>
      <div id="reactive-rows-container"></div>
      <div style="display: flex; justify-content: space-between; margin-top: 12px;">
        <button type="button" id="add-reactive-row"><i class="fas fa-plus"></i> เพิ่มตัวละคร</button>
        <button type="submit"><i class="fas fa-save"></i> บันทึกการตั้งค่า</button>
      </div>
    `;

    const rowsContainer = form.querySelector("#reactive-rows-container");

    const addRow = (data = { discordId: "", name: "", idleImg: "", talkingImg: "" }) => {
      const row = document.createElement("div");
      row.className = "reactive-config-row";
      row.innerHTML = `
        <input type="text" name="discordId" placeholder="เช่น 123456789012345678" value="${data.discordId || ""}" />
        <input type="text" name="name" placeholder="ชื่อแสดงผล" value="${data.name || ""}" />
        <div class="reactive-file-group">
          <input type="text" name="idleImg" placeholder="path/idle.png" value="${data.idleImg || ""}" />
          <button type="button" class="pick-file" data-target="idleImg" title="เลือกไฟล์"><i class="fas fa-file-import"></i></button>
        </div>
        <div class="reactive-file-group">
          <input type="text" name="talkingImg" placeholder="path/talk.png (ไม่ใส่ก็ได้)" value="${data.talkingImg || ""}" />
          <button type="button" class="pick-file" data-target="talkingImg" title="เลือกไฟล์"><i class="fas fa-file-import"></i></button>
        </div>
        <button type="button" class="remove-row" title="ลบแถว"><i class="fas fa-trash"></i></button>
      `;

      row.querySelectorAll(".pick-file").forEach(btn => {
        btn.addEventListener("click", () => {
          const targetName = btn.dataset.target;
          const input = row.querySelector(`input[name="${targetName}"]`);
          new FilePicker({
            type: "image",
            current: input.value,
            callback: (path) => { input.value = path; }
          }).render(true);
        });
      });

      row.querySelector(".remove-row").addEventListener("click", () => row.remove());
      rowsContainer.appendChild(row);
    };

    mappings.forEach(m => addRow(m));
    form.querySelector("#add-reactive-row").addEventListener("click", () => addRow());

    return $(form);
  }

  async _updateObject(event, formData) {
    const rows = this.element[0].querySelectorAll(".reactive-config-row");
    const newMappings = [];

    rows.forEach((row, index) => {
      if (index === 0) return; // ข้ามแถวหัวตาราง
      const discordId = row.querySelector('input[name="discordId"]').value.trim();
      const name = row.querySelector('input[name="name"]').value.trim();
      const idleImg = row.querySelector('input[name="idleImg"]').value.trim();
      const talkingImg = row.querySelector('input[name="talkingImg"]').value.trim();

      if (discordId && idleImg) {
        newMappings.push({ discordId, name, idleImg, talkingImg });
      }
    });

    await game.settings.set(MODULE_ID, "mappings", newMappings);
    ui.notifications.info("บันทึกการตั้งค่า Discord Reactive Portraits เรียบร้อยแล้ว");
  }
}