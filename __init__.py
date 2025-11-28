import json
import os
import subprocess
import tempfile
from pathlib import Path

from binaryninja import BackgroundTaskThread, PluginCommand, log_error, log_info


class XRefGraphGenerator(BackgroundTaskThread):
    def __init__(self, bv):
        BackgroundTaskThread.__init__(self, "Generating XRef Graph...", True)
        self.bv = bv

    def run(self):
        log_info("XRef Graph: Starting")

        data = self.extract_data()
        path = self.save_json(data)
        log_info(path)
        self.launch_viewer(path)

    def extract_data(self):
        nodes = []
        edges = []
        seen = set()

        funcs = self.bv.functions
        total = len(funcs)

        log_info(f"XRef Graph: Found {total} functions")

        for i, f in enumerate(funcs):
            self.progress = f"Analyzing {i + 1}/{total}: {f.name}"

            # Extract HLIL for the function
            hlil_text = []
            try:
                if f.hlil is not None:
                    log_info(f"XRef Graph: Extracting HLIL for {f.name}")
                    for instr in f.hlil.instructions:
                        hlil_text.append({"address": instr.address, "text": str(instr)})
                    log_info(
                        f"XRef Graph: Extracted {len(hlil_text)} HLIL instructions for {f.name}"
                    )
                else:
                    log_info(f"XRef Graph: No HLIL for {f.name}")
            except Exception as e:
                log_error(f"XRef Graph: Error extracting HLIL for {f.name}: {e}")
                hlil_text = []

            nodes.append(
                {
                    "address": f.start,
                    "name": f.name,
                    "size": f.total_bytes,
                    "hlil": hlil_text,
                }
            )

            # Extract call site information with instruction details
            for callee in f.callees:
                edge = (f.start, callee.start)
                if edge not in seen and f.start != callee.start:
                    seen.add(edge)

                    # Find the call instruction details
                    call_sites = []
                    try:
                        # Get all code references from this function to the callee
                        refs = self.bv.get_code_refs(callee.start)
                        for ref in refs:
                            # Check if this reference is from the current function
                            if ref.function and ref.function.start == f.start:
                                # Get disassembly at the call site
                                disasm_lines = self.bv.get_disassembly(ref.address)
                                if disasm_lines:
                                    call_sites.append(
                                        {
                                            "address": ref.address,
                                            "instruction": disasm_lines,
                                        }
                                    )
                                    log_info(
                                        f"XRef Graph: Found call site at 0x{ref.address:x}: {disasm_lines}"
                                    )
                    except Exception as e:
                        log_error(f"XRef Graph: Error extracting call sites: {e}")

                    log_info(
                        f"XRef Graph: Edge {f.name} -> {callee.name}: {len(call_sites)} call sites"
                    )

                    edges.append(
                        {
                            "from": f.start,
                            "to": callee.start,
                            "ref_type": "call",
                            "call_sites": call_sites,
                        }
                    )

        log_info(f"XRef Graph: {len(nodes)} nodes, {len(edges)} edges")

        return {"binary_name": self.bv.file.filename, "nodes": nodes, "edges": edges}

    def save_json(self, data):
        fd, path = tempfile.mkstemp(suffix=".json", prefix="xref_")
        with os.fdopen(fd, "w") as f:
            json.dump(data, f, indent=2)
        log_info(f"XRef Graph: Saved to {path}")
        return path

    def launch_viewer(self, json_path):
        plugin_dir = Path(__file__).parent
        viewer_dir = plugin_dir / "viewer"

        if not viewer_dir.exists():
            log_error(f"XRef Graph: Viewer not found at {viewer_dir}")
            return

        if not (viewer_dir / "node_modules").exists():
            log_error("XRef Graph: Run 'npm install' in viewer directory")
            return

        try:
            log_info("XRef Graph: Launching viewer")
            subprocess.Popen(
                ["npm", "start", "--", "--no-sandbox", json_path],
                cwd="/home/tsuneki/.binaryninja/plugins/xref-graph/viewer",
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
                start_new_session=True,
            )
            log_info("XRef Graph: Viewer launched")
        except Exception as e:
            log_error(f"XRef Graph: Failed to launch: {e}")


def generate_graph(bv):
    task = XRefGraphGenerator(bv)
    task.start()


PluginCommand.register(
    "XRef Graph\\Generate and Visualize",
    "Generate cross-reference graph and launch visualization",
    generate_graph,
)
