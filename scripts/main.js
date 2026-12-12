const MODULE_ID = "discord-reactive-portraits";
const speakingUsers = new Set();
let wsConnection = null;

// รองรับ FilePicker ทั้ง Foundry V12 และ V13+
const FoundryFilePicker = foundry?.applications?.apps?.FilePicker?.implementation ?? FilePicker;
const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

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
  try {
    let container = document.getElementById("discord-reactive-overlay");
    if (!container) {
      container = document.createElement("div");
      container.id = "discord-reactive-overlay";
      document.body.appendChild(container);
    }

    renderReactiveOverlay();

    game.socket.on(`module.${MODULE_ID}`, (payload) => {
      if (payload?.type === "SPEAKING_UPDATE") {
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
  try {
    if (wsConnection) {
      wsConnection.close();
      wsConnection = null;
    }

    const url = game.settings.get(MODULE_ID, "wsUrl");
    if (!url) return;

    wsConnection = new WebSocket(url);

    wsConnection.onopen = () => {
      console.log(`${MODULE_ID} | เชื่อมต่อ Discord Voice Bridge สำเร็จ`);
    };

    wsConnection.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        if (data.type === "SPEAKING_UPDATE") {
          updateSpeakingState(data.discordId, data.speaking);
          game.socket.emit(`module.${MODULE_ID}`, data);
        }
      } catch (err) {
        console.error(`${MODULE_ID} | อ่านข้อมูลจาก Bridge ไม่สำเร็จ:`, err);
      }
    };

    wsConnection.onerror = (err) => {
      console.warn(`${MODULE_ID} | ไม่สามารถเชื่อมต่อ WebSocket ได้:`, err);
    };

    wsConnection.onclose = () => {
      setTimeout(() => {
        if (game.user.isGM) connectDiscordBridge();
      }, 5000);
    };
  } catch (err) {
    console.error(`${MODULE_ID} | WebSocket URL ไม่ถูกต้องหรือถูกบล็อก:`, err);
  }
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

    const addRow = (data = { discordId: "", name: "", idleImg: "", talkingImg: "" }) => {
      const row = document.createElement("div");
      row.className = "reactive-config-row reactive-data-row";
      row.innerHTML = `
        <input type="text" name="discordId" placeholder="เช่น 123456789012345678" value="${data.discordId || ""}" />
        <input type="text" name="name" placeholder="ชื่อแสดงผล" value="${data.name || ""}" />
        <div class="reactive-file-group">
          <input type="text" name="idleImg" placeholder="path/idle.png" value="${data.idleImg || ""}" />
          <button type="button" class="pick-file" data-target="idleImg" title="เลือกไฟล์"><i class="fas fa-file-import"></i></button>
        </div>
        <div class="reactive-file-group">
          <input type="text" name="talkingImg" placeholder="path/talk.png" value="${data.talkingImg || ""}" />
          <button type="button" class="pick-file" data-target="talkingImg" title="เลือกไฟล์"><i class="fas fa-file-import"></i></button>
        </div>
        <button type="button" class="remove-row" title="ลบแถว"><i class="fas fa-trash"></i></button>
      `;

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

    mappings.forEach(m => addRow(m));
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
            newMappings.push({ discordId, name, idleImg, talkingImg });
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