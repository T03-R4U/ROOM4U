// Room4U - Shared mock room store for Admin and Student pages.
import { mockRooms } from "./mock-data.js";

export const ROOM_STATUS_STORAGE_KEY = "room4u_rooms_demo_v1";
export const ROOM_DATA_STORAGE_KEY = "room4u_rooms_data_v1";

function readJSON(key, fallback) {
  try {
    const value = JSON.parse(localStorage.getItem(key) || "null");
    return value ?? fallback;
  } catch (error) {
    console.error(`Không thể đọc dữ liệu ${key}:`, error);
    return fallback;
  }
}

function readSavedRooms() {
  const value = readJSON(ROOM_DATA_STORAGE_KEY, []);
  return Array.isArray(value) ? value : [];
}

function readStatusOverrides() {
  const value = readJSON(ROOM_STATUS_STORAGE_KEY, {});
  return value && typeof value === "object" && !Array.isArray(value) ? value : {};
}

export function getRoomsWithStatus(baseRooms = mockRooms) {
  const savedRooms = readSavedRooms();
  const merged = new Map(baseRooms.map(room => [room.id, { ...room }]));

  // Dữ liệu được Admin thêm mới hoặc chỉnh sửa ghi đè dữ liệu mock theo mã phòng.
  savedRooms.forEach(room => {
    if (room && room.id) {
      merged.set(room.id, { ...(merged.get(room.id) || {}), ...room });
    }
  });

  const overrides = readStatusOverrides();

  return [...merged.values()].map(room => ({
    ...room,
    status: overrides[room.id] || room.status || "active"
  }));
}

export function getRoomByIdFromStore(roomId, baseRooms = mockRooms) {
  return getRoomsWithStatus(baseRooms).find(room => room.id === roomId) ?? null;
}

export function getRoomWithStatus(room) {
  if (!room) return null;
  return getRoomByIdFromStore(room.id) || room;
}

export function saveMockRoom(room) {
  if (!room || !room.id) {
    throw new Error("Thông tin phòng không hợp lệ.");
  }

  const savedRooms = readSavedRooms();
  const index = savedRooms.findIndex(item => item.id === room.id);

  if (index >= 0) {
    savedRooms[index] = { ...savedRooms[index], ...room };
  } else {
    savedRooms.push({ ...room });
  }

  localStorage.setItem(ROOM_DATA_STORAGE_KEY, JSON.stringify(savedRooms));
  return room;
}

export function saveMockRoomStatus(roomId, status) {
  if (!roomId || !["active", "suspended", "maintenance", "under_maintenance"].includes(status)) {
    throw new Error("Mã phòng hoặc trạng thái phòng không hợp lệ.");
  }

  const overrides = readStatusOverrides();
  overrides[roomId] = status;
  localStorage.setItem(ROOM_STATUS_STORAGE_KEY, JSON.stringify(overrides));

  // Đồng bộ trạng thái trong bản ghi phòng đã lưu nếu phòng do Admin tạo/chỉnh sửa.
  const savedRooms = readSavedRooms();
  const saved = savedRooms.find(room => room.id === roomId);
  if (saved) {
    saved.status = status;
    localStorage.setItem(ROOM_DATA_STORAGE_KEY, JSON.stringify(savedRooms));
  }

  return status;
}
