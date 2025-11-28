const { ipcRenderer } = require("electron");
const cytoscape = require("cytoscape");
const dagre = require("cytoscape-dagre");

cytoscape.use(dagre);

let cy;
let graphData = null;

function initGraph() {
  cy = cytoscape({
    container: document.getElementById("cy"),

    style: [
      {
        selector: "node",
        style: {
          "background-color": "#0e639c",
          label: function (ele) {
            const name = ele.data("name");
            const addr = "0x" + ele.data("address").toString(16);
            const size = ele.data("size");
            const incomers = ele.incomers("edge").length;
            const outgoers = ele.outgoers("edge").length;
            return (
              name +
              "\n" +
              addr +
              "\n" +
              size +
              "B\n↓" +
              incomers +
              " ↑" +
              outgoers
            );
          },
          color: "#fff",
          "text-valign": "center",
          "text-halign": "center",
          "font-size": "9px",
          width: "100px",
          height: "65px",
          shape: "roundrectangle",
          "text-wrap": "wrap",
          "text-max-width": "95px",
        },
      },
      {
        selector: "node:selected",
        style: {
          "background-color": "#ff6b6b",
          "border-width": 3,
          "border-color": "#ff0000",
        },
      },
      {
        selector: "edge",
        style: {
          width: 2,
          "line-color": "#4ecdc4",
          "target-arrow-color": "#4ecdc4",
          "target-arrow-shape": "triangle",
          "curve-style": "bezier",
          "arrow-scale": 1,
        },
      },
      {
        selector: "edge:selected",
        style: {
          "line-color": "#ff6b6b",
          "target-arrow-color": "#ff6b6b",
          width: 3,
        },
      },
    ],

    layout: {
      name: "preset",
    },
  });

  // Node click - show side panel with function info and HLIL
  cy.on("tap", "node", function (evt) {
    console.log("=== NODE CLICKED ===");
    const node = evt.target;
    console.log("Node name:", node.data("name"));
    showSidePanel();
    showNodeInfo(node);
    showHLIL(node);
    hideEdgeInfo();
  });

  // Edge click - show side panel with edge/call site info
  cy.on("tap", "edge", function (evt) {
    console.log("=== EDGE CLICKED ===");
    const edge = evt.target;
    console.log("Edge:", edge.data());
    showSidePanel();
    showEdgeInfo(edge);
  });

  // Background click - hide side panel
  cy.on("tap", function (evt) {
    if (evt.target === cy) {
      console.log("=== BACKGROUND CLICKED ===");
      hideSidePanel();
    }
  });
}

// Show/hide side panel and resize Cytoscape to fit
function showSidePanel() {
  console.log("showSidePanel called");
  const panel = document.getElementById("side-panel");

  panel.style.display = "flex";

  // IMPORTANT: Tell Cytoscape to resize to fit the new container size
  cy.resize();
  console.log("Cytoscape resized after showing panel");
}

function hideSidePanel() {
  console.log("hideSidePanel called");
  const panel = document.getElementById("side-panel");

  panel.style.display = "none";

  // IMPORTANT: Tell Cytoscape to resize to fit the new container size
  cy.resize();
  console.log("Cytoscape resized after hiding panel");

  // Also deselect any selected elements
  cy.elements().unselect();
}

function showNodeInfo(node) {
  const data = node.data();
  const incomers = node.incomers("edge").length;
  const outgoers = node.outgoers("edge").length;

  document.getElementById("func-name").textContent = data.name;
  document.getElementById("func-addr").textContent =
    `0x${data.address.toString(16)}`;
  document.getElementById("func-size").textContent = `${data.size} bytes`;
  document.getElementById("func-callers").textContent = incomers;
  document.getElementById("func-callees").textContent = outgoers;
}

function showHLIL(node) {
  const data = node.data();
  const hlilContent = document.getElementById("hlil-content");

  console.log("showHLIL called for node:", data.name);
  console.log("HLIL data:", data.hlil);

  if (!data.hlil || data.hlil.length === 0) {
    hlilContent.innerHTML =
      '<div style="color: #858585; font-style: italic;">No HLIL available for this function</div>';
    console.log("No HLIL data available");
    return;
  }

  console.log("Rendering HLIL with", data.hlil.length, "instructions");
  let html = "";
  data.hlil.forEach((line) => {
    const addrHex = `0x${line.address.toString(16).padStart(8, "0")}`;
    html += `<div class="hlil-line"><span class="hlil-addr">${addrHex}:</span> ${escapeHtml(line.text)}</div>`;
  });

  hlilContent.innerHTML = html;
  console.log("HLIL rendered successfully");
}

function showEdgeInfo(edge) {
  const data = edge.data();
  const edgeInfoPanel = document.getElementById("edge-info-panel");

  // Hide function info and HLIL when showing edge info
  document.getElementById("func-info-panel").style.display = "none";
  document.getElementById("hlil-panel").style.display = "none";

  // Get source and target node names
  const sourceNode = cy.getElementById(data.source);
  const targetNode = cy.getElementById(data.target);
  const sourceName = sourceNode.data("name") || data.source;
  const targetName = targetNode.data("name") || data.target;

  let html = `<h4>Call: ${sourceName} → ${targetName}</h4>`;

  if (!data.call_sites || data.call_sites.length === 0) {
    html +=
      '<div style="color: #858585; font-style: italic;">No call site information available</div>';
  } else {
    html += `<div style="color: #aaa; font-size: 11px; margin-bottom: 8px;">${data.call_sites.length} call site(s)</div>`;
    data.call_sites.forEach((site) => {
      const addrHex = `0x${site.address.toString(16).padStart(8, "0")}`;
      html += `<div class="call-site">`;
      html += `<div class="call-site-addr">${addrHex}:</div>`;
      html += `<div class="call-site-instr">${escapeHtml(site.instruction)}</div>`;
      html += `</div>`;
    });
  }

  edgeInfoPanel.innerHTML = html;
  edgeInfoPanel.style.display = "block";
}

function hideEdgeInfo() {
  document.getElementById("edge-info-panel").style.display = "none";
  // Show function info and HLIL when hiding edge info
  document.getElementById("func-info-panel").style.display = "block";
  document.getElementById("hlil-panel").style.display = "block";
}

function escapeHtml(text) {
  const div = document.createElement("div");
  div.textContent = text;
  return div.innerHTML;
}

function renderGraph(data) {
  graphData = data;

  console.log("=== renderGraph called ===");
  console.log("Total nodes:", data.nodes.length);
  console.log("Total edges:", data.edges.length);

  // Check first node's HLIL
  if (data.nodes.length > 0) {
    console.log("First node:", data.nodes[0].name);
    console.log("First node HLIL:", data.nodes[0].hlil);
    console.log(
      "First node HLIL length:",
      data.nodes[0].hlil ? data.nodes[0].hlil.length : 0,
    );
  }

  document.getElementById("loading").style.display = "none";

  const elements = [];

  data.nodes.forEach((node) => {
    elements.push({
      data: {
        id: node.address.toString(),
        name: node.name,
        address: node.address,
        size: node.size,
        hlil: node.hlil || [],
      },
    });
  });

  // Add edges
  data.edges.forEach((edge) => {
    elements.push({
      data: {
        source: edge.from.toString(),
        target: edge.to.toString(),
        ref_type: edge.ref_type,
        call_sites: edge.call_sites || [],
      },
    });
  });

  cy.elements().remove();
  cy.add(elements);

  const layout = cy.layout({
    name: "dagre",
    rankDir: "TB",
    nodeSep: 50,
    rankSep: 100,
    animate: false,
  });

  layout.run();

  setTimeout(() => {
    cy.fit(null, 50);

    // Test: check if first node has HLIL data
    const nodes = cy.nodes();
    if (nodes.length > 0) {
      const firstNode = nodes[0];
      console.log("After layout - First node data:", firstNode.data());
      console.log("After layout - First node HLIL:", firstNode.data("hlil"));
    }
  }, 100);

  document.getElementById("fit-btn").disabled = false;
  document.getElementById("reset-btn").disabled = false;
  document.getElementById("center-btn").disabled = false;

  updateStatus(data);
}

function updateStatus(data) {
  const binaryName = data.binary_name
    ? data.binary_name.split("/").pop()
    : "Unknown";
  document.getElementById("status").textContent = `Elf: ${binaryName}`;
  document.getElementById("stats").textContent =
    `${data.nodes.length} functions | ${data.edges.length} calls`;
}

function showError(message) {
  document.getElementById("loading").style.display = "none";
  document.getElementById("error").style.display = "block";
  document.getElementById("error-message").textContent = message;
}

document.getElementById("fit-btn").addEventListener("click", () => {
  cy.fit(null, 50);
});

document.getElementById("reset-btn").addEventListener("click", () => {
  cy.zoom(1);
});

document.getElementById("center-btn").addEventListener("click", () => {
  cy.center();
});

ipcRenderer.on("load-graph", (event, data) => {
  console.log("Received graph data:", data);
  renderGraph(data);
});

ipcRenderer.on("load-error", (event, message) => {
  console.error("Error loading graph:", message);
  showError(message);
});

initGraph();
