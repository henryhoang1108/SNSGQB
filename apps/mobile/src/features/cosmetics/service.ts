import { z } from "zod";
import { api, ApiError } from "@/api/client";
import { assertRelationOwner } from "@/features/relationships/service";
import {
  cosmeticId, equipReceipt, inventoryPage, shopItem, shopPage, unequipReceipt,
  type InventoryFilters, type ShopFilters,
} from "./model";

async function read<T>(owner: string, schema: z.ZodType<T>, request: () => Promise<unknown>) {
  assertRelationOwner(owner);
  const raw = await request();
  assertRelationOwner(owner);
  const result = schema.safeParse(raw);
  if (!result.success) throw new ApiError("INVALID_RESPONSE", "Phản hồi vật phẩm không hợp lệ.", 200);
  return result.data;
}

export function getShop(owner: string, filters: ShopFilters, after?: number, signal?: AbortSignal) {
  return read(owner, shopPage, () => api.get("/cosmetics/shop", { ...filters, after }, { signal }));
}

export function getInventory(owner: string, filters: InventoryFilters, after?: number, signal?: AbortSignal) {
  return read(owner, inventoryPage, () => api.get("/cosmetics/my-inventory", { ...filters, after }, { signal }));
}

export function buyCosmetic(owner: string, id: number) {
  const cosmetic = cosmeticId.parse(id);
  return read(owner, shopItem.refine(item => item.cosmetic_id === cosmetic),
    () => api.post(`/cosmetics/${cosmetic}/buy`, undefined, { skipRefresh: true }));
}

export function equipCosmetic(owner: string, id: number) {
  const cosmetic = cosmeticId.parse(id);
  return read(owner, equipReceipt.refine(item => item.cosmetic_id === cosmetic),
    () => api.put("/cosmetics/equip", { cosmetic_id: cosmetic }, { skipRefresh: true }));
}

export function unequipCosmetic(owner: string, id: number) {
  const cosmetic = cosmeticId.parse(id);
  return read(owner, unequipReceipt.refine(receipt => !("cosmetic_id" in receipt.unequipped_item) ||
    receipt.unequipped_item.cosmetic_id === cosmetic),
  () => api.put("/cosmetics/unequip", { cosmetic_id: cosmetic }, { skipRefresh: true }));
}

export function cosmeticIssue(error: unknown, action?: "buy" | "equip" | "unequip") {
  if (!(error instanceof ApiError)) return "Chưa thực hiện được thao tác. Vui lòng thử lại.";
  if (error.code === "PRICE_CHANGED") return "Giá vật phẩm đã thay đổi. Kiểm tra giá mới trước khi mua.";
  if (error.code === "SLOT_CHANGED") return "Vật phẩm đang dùng đã thay đổi. Kiểm tra vị trí trang bị rồi thử lại.";
  if (error.code === "BUSY") return "Một thao tác khác đang xử lý. Vui lòng chờ.";
  if (error.status === 401) return "Phiên đăng nhập không còn hiệu lực. Hãy đăng nhập lại.";
  if (action === "buy" && (["1010", "ACTION_ALREADY_PERFORMED"].includes(error.code) || error.status === 409)) return "Bạn đã sở hữu vật phẩm này.";
  if (["3019", "COSMETIC_EXPIRED"].includes(error.code) || error.status === 410) return action === "buy" ? "Vật phẩm đã hết hạn mở bán." : "Vật phẩm đã hết hạn sử dụng.";
  if (["3018", "COSMETIC_NOT_OWNED"].includes(error.code)) return "Bạn chưa sở hữu vật phẩm này.";
  if (action === "buy" && (["3008", "ACTION_NOT_ALLOWED"].includes(error.code) || error.status === 403)) return "Không đủ Xu để mua vật phẩm.";
  if (error.status === 404 || ["3007", "RESOURCE_NOT_FOUND"].includes(error.code)) return "Không tìm thấy vật phẩm.";
  if (action === "unequip" && (["3008", "ACTION_NOT_ALLOWED"].includes(error.code) || error.status === 403)) return "Vật phẩm này hiện không được trang bị.";
  if (error.status === 0) return "Kết nối bị gián đoạn. Hãy kiểm tra mạng và thử lại.";
  return "Chưa xử lý được yêu cầu. Vui lòng thử lại.";
}
