
import {
  mockRequests,
  mockAdminRequests,
  mockMaintenanceSchedules
} from "./mock-data.js";

const STORAGE_KEY = "room4u_requests_demo_v1";
const OLD_STUDENT_KEY = "room4u_student_requests_demo";

function normalizeAdminRequest(item) {
  return {
    ...item,
    submitted: item.sender,
    requesterName: item.student,
    student: item.student,
    start: item.start,
    end: item.end
  };
}

function getInitialRequests() {
  const studentRequests = mockRequests.map(item => ({ ...item }));
  const adminRequests = mockAdminRequests.map(normalizeAdminRequest);

  const combined = [...studentRequests];

  adminRequests.forEach(item => {
    if (!combined.some(request => request.id === item.id)) {
      combined.push(item);
    }
  });

  return combined;
}


export function getMockRequests() {
  try {
    const initialRequests = getInitialRequests();
    const saved = localStorage.getItem(STORAGE_KEY);

    if (saved === null) {
      const oldStudentData = localStorage.getItem(OLD_STUDENT_KEY);

      if (oldStudentData) {
        const oldRequests = JSON.parse(oldStudentData);

        if (Array.isArray(oldRequests)) {
          oldRequests.forEach(item => {
            const index = initialRequests.findIndex(
              request => request.id === item.id
            );

            if (index >= 0) {
              initialRequests[index] = {
                ...initialRequests[index],
                ...item
              };
            } else {
              initialRequests.push(item);
            }
          });
        }
      }

      saveMockRequests(initialRequests);
      return initialRequests;
    }

    const savedRequests = JSON.parse(saved);

    if (!Array.isArray(savedRequests)) {
      return initialRequests;
    }

    // Giữ dữ liệu mẫu mới nhất và ghép với dữ liệu đã lưu.
    const mergedRequests = [...initialRequests];

    savedRequests.forEach(item => {
      const index = mergedRequests.findIndex(
        request => request.id === item.id
      );

      if (index >= 0) {
        mergedRequests[index] = {
          ...mergedRequests[index],
          ...item
        };
      } else {
        mergedRequests.push(item);
      }
    });

    saveMockRequests(mergedRequests);
    return mergedRequests;

  } catch (error) {
    console.error("Không thể đọc mock requests:", error);
    return getInitialRequests();
  }
}


export function saveMockRequests(requests) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(requests));
}

export function addMockRequest(request) {
  const requests = getMockRequests();

  if (requests.some(item => item.id === request.id)) {
    throw new Error("Mã yêu cầu đã tồn tại.");
  }

  requests.unshift(request);
  saveMockRequests(requests);

  return request;
}

export function getMockRequestById(id) {
  return getMockRequests().find(item => item.id === id) || null;
}

export function updateMockRequest(id, updates) {
  const requests = getMockRequests();
  const index = requests.findIndex(item => item.id === id);

  if (index === -1) return null;

  requests[index] = {
    ...requests[index],
    ...updates
  };

  saveMockRequests(requests);

  return requests[index];
}



const MAINTENANCE_STORAGE_KEY = "room4u_s08_maintenance_v1";

export function getMockMaintenanceSchedules() {
  try {
    const saved = localStorage.getItem(MAINTENANCE_STORAGE_KEY);

    if (saved === null) {
      return mockMaintenanceSchedules.map(item => ({ ...item }));
    }

    const schedules = JSON.parse(saved);

    return Array.isArray(schedules)
      ? schedules
      : mockMaintenanceSchedules.map(item => ({ ...item }));
  } catch (error) {
    console.error("Không thể đọc lịch bảo trì:", error);
    return mockMaintenanceSchedules.map(item => ({ ...item }));
  }
}

export function saveMockMaintenanceSchedules(schedules) {
  localStorage.setItem(
    MAINTENANCE_STORAGE_KEY,
    JSON.stringify(schedules)
  );
}
