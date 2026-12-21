
/**
 * Room Mapper
 * Chuẩn hóa dữ liệu Mock/API thành cấu trúc dùng chung cho UI.
 */

const EQUIPMENT_MAP = {
    WHITEBOARD: "whiteboard",
    DISPLAY_SCREEN: "screen",
    POWER_OUTLET: "power",
    AIR_CONDITIONER: "air-conditioning",
    WIFI: "wifi",
};

const ROOM_IMAGES = {
    "fixture-r02.jpg": "../../assets/images/rooms/room-r02.jpg",
    "fixture-r03.jpg": "../../assets/images/rooms/room-r03.jpg",
    "fixture-r04.jpg": "../../assets/images/rooms/room-r04.jpg",
    "room-r01.jpg": "../../assets/images/rooms/room-r01.jpg",
    "room-r02.jpg": "../../assets/images/rooms/room-r02.jpg",
    "room-r03.jpg": "../../assets/images/rooms/room-r03.jpg",
    "room-r04.jpg": "../../assets/images/rooms/room-r04.jpg",
    "room-r05.jpg": "../../assets/images/rooms/room-r05.jpg",
    "room-r06.jpg": "../../assets/images/rooms/room-r06.jpg",
    "room-r07.jpg": "../../assets/images/rooms/room-r07.jpg",
    "room-r08.jpg": "../../assets/images/rooms/room-r08.jpg",
};

const FALLBACK_IMAGE = "../../assets/images/rooms/room-r01.jpg";

function normalizeStatus(room, source = "api") {
    const value = source === "mock"
        ? room.status
        : room.displayStatus || room.state;

    const status = String(value || "").toLowerCase();

    if (status === "active") return "active";
    if (status === "suspended") return "suspended";
    if (status === "under_maintenance" || status === "maintenance") {
        return "under_maintenance";
    }

    throw new Error(`Trạng thái phòng không hợp lệ: ${value}`);
}

function mapEquipment(codes = []) {
    if (!Array.isArray(codes)) return [];

    return codes.map(code =>
        EQUIPMENT_MAP[code] || String(code).toLowerCase()
    );
}

/**
 * Chuẩn hóa một phòng từ Mock Data hoặc Backend API.
 */
export function mapRoom(room, source = "api") {
    if (!room) {
        throw new Error("Room data không hợp lệ.");
    }

    // Mock data đã gần với cấu trúc UI.
    if (source === "mock") {
        return {
            id: room.id,
            code: room.id,
            name: room.name,
            capacity: Number(room.capacity),
            floor: Number(room.floor),
            amenities: [...(room.amenities || [])],
            status: normalizeStatus(room, "mock"),
            hasAvailability: null,
            image: room.image || FALLBACK_IMAGE,
            imageAlt: room.imageAlt || room.name,
        };
    }

    const photoRef = room.photoRef || "";
    const photoName = photoRef.split("/").pop();

    return {
        id: room.id,
        code: room.code,
        name: room.name,
        capacity: Number(room.capacity),
        description: room.description || "",
        floor: room.floor ?? "Chưa cập nhật",
        amenities: mapEquipment(room.equipmentCodes || []),
        status: normalizeStatus(room, "api"),
        hasAvailability: room.hasAvailability ?? null,
        image: ROOM_IMAGES[photoName] || FALLBACK_IMAGE,
        imageAlt: `Không gian ${room.name || room.code || "phòng học nhóm"}`
    };
}

export function mapRooms(rooms, source = "api") {
    if (!Array.isArray(rooms)) {
        return [];
    }

    return rooms.map(room => mapRoom(room, source));
}
