import json
import re
import os
import sys
import asyncio
from urllib.parse import parse_qs, urlparse
from highrise import BaseBot, Item, Position
from highrise.models import ClothingItem, SessionMetadata

POSITION_FILE = "saved_bot_position.json"

class WardrobeBot(BaseBot):
    """
    بوت Highrise لتلبيس القطع تلقائياً عبر أوامر الدردشة:
    - تحليل رابط العنصر أو المعرف
    - فحص المظهر الحالي وتجنب التكرار
    - استبدال الفئات المتطابقة مع الحفاظ على طبقة الجسد (body-flesh)
    - الشراء التلقائي من المتجر إذا لم تكن القطعة مملوكة
    - النقل التلقائي إلى آخر موقع محفوظ فور دخول الغرفة
    """

    async def on_start(self, session_metadata: SessionMetadata) -> None:
        """عند بدء الاتصال ودخول البوت للغرفة، يتم نقله تلقائياً إلى آخر موقع محفوظ"""
        print(f"✨ Bot connected: User ID {session_metadata.user_id}")
        await asyncio.sleep(2.0)
        await self.teleport_to_last_saved_position()

    async def teleport_to_last_saved_position(self) -> None:
        """نقل البوت لآخر موقع محفوظ في ملف الإعدادات"""
        try:
            if not os.path.exists(POSITION_FILE):
                print("ℹ️ [Room Entry] No saved position found.")
                return

            with open(POSITION_FILE, "r", encoding="utf-8") as f:
                pos_data = json.load(f)

            if pos_data and "x" in pos_data:
                target_pos = Position(
                    x=float(pos_data["x"]),
                    y=float(pos_data.get("y", 0.0)),
                    z=float(pos_data.get("z", 0.0)),
                    facing=pos_data.get("facing", "FrontRight")
                )
                await self.highrise.teleport(self.highrise.my_id, target_pos)
                print(f"🏡 [Room Entry] Bot teleported to last saved position: ({target_pos.x}, {target_pos.y}, {target_pos.z})")
        except Exception as e:
            print(f"Error teleporting to saved position: {e}")

    async def on_chat(self, user, message: str) -> None:
        text = message.strip()
        text_clean = text.lower()
        
        # دعم أوامر حفظ الموقع
        if text_clean in ["احفظ", "احفظ الموقع", "احفظ المكان", "احفظ مكانك", "احفظ موقعك", "تثبيت البوت", "ثبت البوت"]:
            try:
                room_users = await self.highrise.get_room_users()
                for u, pos in room_users.content:
                    if u.id == user.id and isinstance(pos, Position):
                        pos_dict = {
                            "x": pos.x,
                            "y": pos.y,
                            "z": pos.z,
                            "facing": pos.facing
                        }
                        with open(POSITION_FILE, "w", encoding="utf-8") as f:
                            json.dump(pos_dict, f, indent=2)
                        await self.highrise.chat(f"📍✨ تم حفظ هذا الموقع كمقر دائم للبوت! سينتقل إليه تلقائياً عند كل دخول للغرفة. ({pos.x:.1f}, {pos.y:.1f}, {pos.z:.1f})")
                        return
                await self.highrise.chat("⚠️ يرجى التحرك خطوة واحدة في الغرفة ثم كتابة 'احفظ' مجدداً.")
            except Exception as e:
                print(f"Error saving position: {e}")
            return

        # دعم أوامر التلبيس: "البس <رابط>" أو "!البس <رابط>" أو "wear <رابط>"
        if text.startswith("البس ") or text.startswith("!البس ") or text.startswith("wear ") or text.startswith("!wear "):
            url_or_id = re.sub(r"^!?\s*(البس|wear)\s+", "", text, flags=re.IGNORECASE).strip()
            await self.equip_item_from_url(user, url_or_id)
        elif text in ["البس", "!البس", "wear", "!wear"]:
            await self.highrise.chat("💡 طريقة الاستخدام: اكتب 'البس <رابط القطعة أو معرّفها>'\nمثال: البس https://high.rs/item?id=pants-f_sweatpants&type=clothing")

    async def equip_item_from_url(self, user, url_or_id: str) -> None:
        """استخراج بيانات القطعة وتلبيسها للبوت مع الشراء التلقائي إذا لم تكن مملوكة"""
        try:
            # 1. تحليل الرابط واستخراج المعلمات (URL Parsing)
            item_id = None
            item_type = "clothing"

            if "http://" in url_or_id or "https://" in url_or_id or "item?" in url_or_id:
                parsed_url = urlparse(url_or_id)
                query_params = parse_qs(parsed_url.query)
                item_id = query_params.get("id", [None])[0]
                item_type = query_params.get("type", ["clothing"])[0]

                if not item_id and "/item/" in parsed_url.path:
                    path_match = re.search(r"/item/([a-zA-Z0-9_\-]+)", parsed_url.path)
                    if path_match:
                        item_id = path_match.group(1)
            else:
                # معرّف مباشر
                item_id = url_or_id.strip()

            if not item_id:
                await self.highrise.chat("❌ الرابط غير صالح، لم يتم العثور على المعرف (id).")
                return

            # 2. جلب الملابس الحالية للبوت
            current_outfit_response = await self.highrise.get_my_outfit()
            current_outfit = list(current_outfit_response.outfit) if current_outfit_response and hasattr(current_outfit_response, "outfit") else []

            # 3. التحقق مما إذا كان العنصر ملبوساً بالفعل
            already_wearing = any(getattr(item, "id", None) == item_id for item in current_outfit)
            if already_wearing:
                await self.highrise.chat("⚠️ البوت يرتدي هذه القطعة بالفعل!")
                return

            # 4. محاولة تجهيز العنصر (استبدال القطعة من نفس الفئة)
            category_prefix = item_id.split('-')[0].lower()

            # إزالة القطعة القديمة من نفس الفئة مع الحفاظ الدائم على body-flesh
            updated_outfit = []
            for item in current_outfit:
                i_id = getattr(item, "id", "")
                if i_id == "body-flesh" or i_id.startswith("body-"):
                    updated_outfit.append(item)
                elif not i_id.lower().startswith(category_prefix + "-"):
                    updated_outfit.append(item)

            # شرط طبقة الجسد الأساسية: body-flesh إلزامي
            if not any(getattr(item, "id", None) == "body-flesh" for item in updated_outfit):
                updated_outfit.insert(0, Item(type="clothing", id="body-flesh"))

            # إضافة القطعة الجديدة
            new_item = Item(type=item_type or "clothing", id=item_id)
            updated_outfit.append(new_item)

            # 5. محاولة تغيير المظهر
            try:
                await self.highrise.set_outfit(outfit=updated_outfit)
                await self.highrise.chat(f"✅ تم لبس القطعة بنجاح! ({item_id})")
            except Exception as e:
                # 6. في حال فشل اللبس لعدم امتلاك القطعة، يتم الشراء التلقائي
                await self.highrise.chat("🛒 القطعة غير موجودة بالمخزون، جاري الشراء...")
                
                # تنفيذ الشراء عبر الـ SDK
                buy_result = await self.highrise.buy_item(item_id=item_id)
                
                if buy_result == "success" or buy_result is True:
                    await self.highrise.set_outfit(outfit=updated_outfit)
                    await self.highrise.chat("🎉 تم الشراء واللبس بنجاح!")
                else:
                    await self.highrise.chat(f"❌ تعذر شراء القطعة. السبب: {buy_result}")

        except Exception as err:
            print(f"Error executing equip command: {err}")
            await self.highrise.chat("❌ حدث خطأ أثناء معالجة الرابط.")

if __name__ == "__main__":
    from highrise.__main__ import *
