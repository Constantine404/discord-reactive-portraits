# Discord Reactive PNG Portraits

Show mapped PNG portraits in Foundry VTT and animate them when their linked Discord users speak.

## ภาษาไทย

โมดูลนี้แสดงภาพตัวละครใน Foundry VTT และสลับจากภาพ Idle เป็นภาพ Talking เมื่อ Discord Bot แจ้งสถานะการพูด รองรับ Foundry VTT V12–V14 ตามข้อมูล compatibility ใน `module.json` โดยใช้ ApplicationV2 และ FilePicker API ที่เหมาะกับรุ่น Foundry

### ความต้องการ

- Foundry VTT รุ่น 12, 13 หรือ 14
- Discord Bot หรือ WebSocket Bridge ที่เชื่อมต่อ Discord Voice และส่ง speaking events ตาม [โปรโตคอลด้านล่าง](#โปรโตคอล-websocket)
- ผู้ใช้ที่เป็น GM สำหรับตั้งค่าโมดูลและเชื่อมต่อ WebSocket

> โมดูลนี้ไม่มี Discord Bot รวมอยู่ด้วย และไม่ได้เชื่อมต่อ Discord โดยตรง ต้องเตรียม WebSocket Bridge แยกต่างหาก

### ติดตั้ง

1. ใน Foundry VTT เปิด **Add-on Modules → Install Module**
2. วาง Manifest URL นี้ แล้วเลือกติดตั้ง:

   `https://github.com/Constantine404/discord-reactive-portraits/releases/latest/download/module.json`

3. เปิดใช้งาน **Discord Reactive PNG Portraits** ใน World แล้วโหลดหน้า Foundry ใหม่

หากติดตั้งด้วยตนเอง ดาวน์โหลด `module.zip` จาก [GitHub Releases](https://github.com/Constantine404/discord-reactive-portraits/releases) แล้วติดตั้งในโฟลเดอร์ Modules ของ Foundry

### ตั้งค่า

1. เริ่ม World ในฐานะ GM แล้วเปิด **Game Settings → Configure Settings → Module Settings**
2. ตั้งค่า **Discord Bridge WebSocket URL** ให้ตรงกับ WebSocket Server (ค่าเริ่มต้นคือ `ws://localhost:8765`)
3. เปิดเมนู **จัดการภาพ PNG และ Discord ID**
4. เพิ่ม Discord User ID, ชื่อตัวละคร (ไม่บังคับ), ภาพ Idle และภาพ Talking (ไม่บังคับ) แล้วบันทึก
5. เปิดเมนู **ปรับตำแหน่งและขนาดภาพ** เพื่อกำหนดตำแหน่งและขนาดเริ่มต้นของกลุ่มภาพ
6. หากต้องการกำหนดแยกแต่ละตัว เปิดเมนู **จัดตำแหน่ง/ขนาด/เลเยอร์รายภาพ** แล้วเลือกใช้ตำแหน่งเฉพาะ ป้อนพิกัดจากขอบซ้าย/ล่าง ขนาดภาพ และ z-index (ค่ามากจะแสดงอยู่ด้านหน้า) ภาพที่ไม่ได้เปิดใช้ตำแหน่งเฉพาะจะยังใช้ค่าเริ่มต้นของกลุ่ม

หา Discord User ID ได้โดยเปิด **Discord Settings → Advanced → Developer Mode** จากนั้นคลิกขวาที่ผู้ใช้แล้วเลือก **Copy User ID** ภาพ Idle เป็นข้อมูลที่ต้องระบุ ส่วนภาพ Talking ที่เว้นว่างไว้จะใช้ภาพ Idle แทน

การตั้งค่ารูปภาพ, Discord ID, ตำแหน่ง, ขนาด และเลเยอร์ เป็นการตั้งค่าระดับ World ผู้เล่นทุกคนใน World จะเห็นภาพและสถานะที่ GM กำหนด

### โปรโตคอล WebSocket

Bridge ต้องส่งข้อความ JSON แบบ text ผ่าน WebSocket เมื่อสถานะผู้ใช้เปลี่ยน โดยใช้รูปแบบนี้:

```json
{
  "type": "SPEAKING_UPDATE",
  "discordId": "123456789012345678",
  "speaking": true
}
```

- `type` ต้องเป็น `"SPEAKING_UPDATE"`
- `discordId` ต้องเป็น Discord User ID ชนิด string
- `speaking` ต้องเป็น boolean: `true` เมื่อเริ่มพูด และ `false` เมื่อหยุดพูด

เฉพาะ GM client ที่เชื่อมต่อกับ Bridge จากนั้นโมดูลจะส่งสถานะไปยังผู้เล่นคนอื่นผ่าน Foundry socket และพยายามเชื่อมต่อใหม่ทุก 5 วินาทีเมื่อการเชื่อมต่อปิด

### เครือข่ายและความปลอดภัย

- `localhost` หมายถึงเครื่องที่เปิดหน้า Foundry ฝั่ง GM ไม่จำเป็นต้องเป็นเครื่องที่รันเซิร์ฟเวอร์ Foundry หรือ Discord Bot
- เบราว์เซอร์อาจบล็อก `ws://` เมื่อหน้า Foundry เปิดผ่าน HTTPS ให้ใช้ WebSocket แบบปลอดภัย (`wss://`) ผ่าน reverse proxy หรือการตั้งค่าเครือข่ายที่เหมาะสม
- จำกัดการเข้าถึง WebSocket Bridge ให้เฉพาะเครือข่ายหรือเครื่องที่ต้องใช้งาน และอย่าเปิดพอร์ตสู่สาธารณะโดยไม่จำเป็น
- ไฟล์ภาพต้องอยู่ในตำแหน่งที่ผู้เล่นทุกคนเข้าถึงได้ เช่น โฟลเดอร์ไฟล์ของ Foundry

### แก้ปัญหาเบื้องต้น

- **เชื่อมต่อ Bridge ไม่ได้:** ตรวจ URL, พอร์ต, firewall และข้อจำกัด HTTPS/`ws://` ใน Console ของเบราว์เซอร์
- **มีภาพแต่ไม่เปลี่ยนตามเสียง:** ตรวจ Discord User ID และดูว่า Bridge ส่งทั้ง `speaking: true` และ `speaking: false` โดยใช้ ID ชนิด string
- **ผู้เล่นไม่เห็นภาพ:** ตรวจว่าไฟล์ภาพเข้าถึงได้จากเครื่องผู้เล่น และบันทึกการตั้งค่าใน World แล้ว

## English

This module displays character portraits in Foundry VTT and switches from an idle image to a talking image when a linked Discord user speaks. It targets Foundry VTT V12–V14 as declared in `module.json`, using ApplicationV2 and the FilePicker API available for the running Foundry version.

### Requirements

- Foundry VTT version 12, 13, or 14
- A separate Discord Bot or WebSocket Bridge that connects to Discord Voice and sends events using the [WebSocket protocol below](#websocket-protocol)
- A GM account to configure the module and connect to the WebSocket server

> The Discord Bot is not included. This module does not connect to Discord directly; provide a WebSocket Bridge separately.

### Installation

1. In Foundry VTT, open **Add-on Modules → Install Module**.
2. Enter this Manifest URL and install:

   `https://github.com/Constantine404/discord-reactive-portraits/releases/latest/download/module.json`

3. Enable **Discord Reactive PNG Portraits** in your World, then reload Foundry.

For manual installation, download `module.zip` from [GitHub Releases](https://github.com/Constantine404/discord-reactive-portraits/releases) and install it in Foundry's Modules directory.

### Configuration

1. Start the World as a GM and open **Game Settings → Configure Settings → Module Settings**.
2. Set **Discord Bridge WebSocket URL** to the address of your WebSocket server (default: `ws://localhost:8765`).
3. Open **Manage PNG Images and Discord IDs**.
4. Add a Discord User ID, an optional character name, an idle image, and an optional talking image, then save.
5. Open **ปรับตำแหน่งและขนาดภาพ** (Adjust Portrait Position and Size) to set the default group position and image size.
6. To configure portraits independently, open **จัดตำแหน่ง/ขนาด/เลเยอร์รายภาพ** (Set Per-Portrait Position/Size/Layer), enable custom layout for each portrait, then set its left/bottom screen coordinates, size, and z-index. Higher z-index values appear in front. Portraits without a custom layout keep using the group defaults.

To find a Discord User ID, enable **Developer Mode** under **Discord Settings → Advanced**, then right-click the user and choose **Copy User ID**. An idle image is required. If no talking image is provided, the idle image remains visible while the speaking animation is applied.

Portrait mappings and layout are stored at the World level, so the GM-configured images, per-portrait position, size, layer, and speaking states are shared with all players in that World.

### WebSocket Protocol

The Bridge must send JSON text messages over WebSocket whenever a user's speaking state changes:

```json
{
  "type": "SPEAKING_UPDATE",
  "discordId": "123456789012345678",
  "speaking": true
}
```

- `type` must be `"SPEAKING_UPDATE"`.
- `discordId` must be the Discord User ID as a string.
- `speaking` must be a boolean: `true` when the user starts speaking and `false` when they stop.

Only the GM client connects to the Bridge. The module then relays speaking updates to other players through Foundry's socket and retries the connection every 5 seconds after it closes.

### Networking and Security

- `localhost` refers to the machine running the Foundry page in the GM's browser. It may not be the machine hosting Foundry or the Discord Bot.
- Browsers may block `ws://` when Foundry is served over HTTPS. Use a secure WebSocket (`wss://`) through an appropriately configured reverse proxy or network setup.
- Restrict access to the WebSocket Bridge to the required machines or network; avoid exposing its port publicly.
- Store images where all players can access them, such as Foundry's user data.

### Troubleshooting

- **Cannot connect to the Bridge:** Check the URL, port, firewall, and HTTPS/`ws://` restrictions in the browser console.
- **Portraits do not react to speech:** Check the Discord User ID and confirm that the Bridge sends both `speaking: true` and `speaking: false` with the ID as a string.
- **Players cannot see portraits:** Make sure the image files are accessible from player clients and that the World settings were saved.
