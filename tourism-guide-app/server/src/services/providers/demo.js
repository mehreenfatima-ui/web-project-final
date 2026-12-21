// NOT real recognition. A fixed answer so the whole feature can be demonstrated before an API is connected.
export async function demoProvider() {
  return {
    available: true,
    labels: [{ name: "Lake", score: 0.92 }, { name: "Mountain", score: 0.88 }, { name: "Boat", score: 0.71 }, { name: "Scenic", score: 0.6 }],
    landmark: null,
  };
}
