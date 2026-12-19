
import {
    mockRooms,
    mockMaintenanceSchedules
} from "./mock-data.js";
import { mapRooms } from "./room-mapper.js";
import { getRooms } from "./api.js";
import { getRoomsWithStatus } from "./room-store.js";

// Giữ mock cho đến khi backend có dữ liệu và sẵn sàng tích hợp.
const ROOM_DATA_SOURCE = "mock";

export async function getRoomsForSearch(params = {}) {
    switch (ROOM_DATA_SOURCE) {
        case "mock":
            return getMockRooms(params);

        case "api":
            return getApiRooms(params);

        default:
            throw new Error(
                `Nguồn dữ liệu phòng không hợp lệ: ${ROOM_DATA_SOURCE}`
            );
    }
}

async function getMockRooms(params = {}) {
    let rooms = mapRooms(getRoomsWithStatus(mockRooms), "mock");

    const selectedDate = params.date;

    // Xác định phòng có lịch bảo trì trong ngày được chọn
    rooms = rooms.map(room => {
        const hasMaintenanceOnDate = mockMaintenanceSchedules.some(
            maintenance =>
                maintenance.roomId === room.id &&
                maintenance.status === "ACTIVE" &&
                selectedDate >= maintenance.startDate &&
                selectedDate <= maintenance.endDate
        );

        return {
            ...room,
            hasMaintenanceOnDate
        };
    });

    // Lọc theo sức chứa
    if (params.groupSize) {
        rooms = rooms.filter(
            room => room.capacity >= Number(params.groupSize)
        );
    }

    // Lọc theo tiện ích
    if (params.equipmentCodes?.length) {
        rooms = rooms.filter(room =>
            params.equipmentCodes.every(code =>
                room.amenities.includes(code)
            )
        );
    }

    return rooms;
}

async function getApiRooms(params = {}) {
    const response = await getRooms({
        date: params.date,
        page: params.page || 1,
        pageSize: params.pageSize || 20,
        groupSize: params.groupSize,
        equipmentCodes: params.equipmentCodes
    });

    if (!response || !Array.isArray(response.items)) {
        throw new Error(
            "API danh sách phòng không trả về dữ liệu items hợp lệ."
        );
    }

    return mapRooms(response.items, "api");
}
