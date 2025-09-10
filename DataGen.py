import random
from flask import Flask, render_template, request, jsonify, Response
from io import BytesIO
from datetime import datetime, timedelta
import json
import os
import re

# Initialize Flask app
app = Flask(__name__)

# --- Global state for incremental values ---
# This dictionary will persist the state of energy meters across multiple requests
INCREMENTAL_STATE = {}

# Load master data from JSON files
# IMPORTANT: These files (parameter_master.json, event_master.json) are required for the app to run.
PARAMS_JSON_PATH = os.path.join(os.path.dirname(__file__), 'parameter_master.json')
with open(PARAMS_JSON_PATH, 'r') as f:
    PARAMS_DATA = json.load(f)

EVENT_JSON_PATH = os.path.join(os.path.dirname(__file__), 'event_master.json')
with open(EVENT_JSON_PATH, 'r') as f:
    EVENT_DATA = json.load(f)

def safe_float(val, default=0.0):
    """Safely converts a value to a float, returning a default if it fails."""
    try:
        return float(val)
    except (TypeError, ValueError):
        return default

@app.route('/')
def index():
    """Renders the main page and provides parameter types for the UI."""
    param_types = list(PARAMS_DATA.keys())
    return render_template('index.html', param_types=param_types)

@app.route('/get_uom_categories')
def get_uom_categories():
    """Returns the UOM categories for a given parameter type."""
    param_type = request.args.get('param_type')
    for key in PARAMS_DATA:
        if key.lower() == param_type.lower():
            param_type = key
            break
    else:
        return jsonify([])
    return jsonify(list(PARAMS_DATA.get(param_type, {}).keys()))

@app.route('/get_param_names')
def get_param_names():
    """Returns the parameter names for a given UOM category."""
    param_type = request.args.get('param_type')
    uom_category = request.args.get('uom_category')
    for key in PARAMS_DATA:
        if key.lower() == param_type.lower():
            param_type = key
            break
    else:
        return jsonify([])
    return jsonify(PARAMS_DATA.get(param_type, {}).get(uom_category, []))

@app.route('/get_event_names')
def get_event_names():
    """Returns the list of available event names."""
    return jsonify(list(EVENT_DATA.keys()))

@app.route('/get_event_categories')
def get_event_categories():
    """Returns the categories for a given event name."""
    event_name = request.args.get('event_name')
    if not event_name:
        return jsonify([])
    return jsonify(list(EVENT_DATA.get(event_name, {}).get('Category', {}).keys()))

def build_combined_line(meter, id1, id2, id3, values):
    """Helper to format a line for the Instant and Event data types."""
    joined = ", ".join(f"{k} = {v}" for k, v in values)
    return f"{meter}~~{id1}~{id2}~{id3}~{joined}\n"

def generate_event_data(data):
    """Generates and returns a BytesIO stream for event data."""
    meters = [m.strip() for m in data.get('meters', '').split(',') if m.strip()]
    events = data.get('events', [])
    params = data.get('params', [])

    def parse_date(s):
        """Parses a date string from the UI, supporting two formats."""
        for fmt in ('%Y-%m-%dT%H:%M', '%Y-%m-%d %H:%M:%S'):
            try:
                return datetime.strptime(s, fmt)
            except ValueError:
                continue
        raise ValueError(f"Invalid date format: {s}")

    # Use occurrence_time and restoration_time directly from the request data
    occ_time_str = data.get('occurrence_time')
    rest_time_str = data.get('restoration_time')

    if not occ_time_str or not rest_time_str:
        raise ValueError("Occurrence and Restoration times are required for event data generation.")

    occ_time = parse_date(occ_time_str)
    rest_time = parse_date(rest_time_str)
    
    header = "Equipment_ID~Alt_Equipment_ID~Event_CD~EventTime~EVENT_Reporting_Time~Event_Values\n"
    output = BytesIO()
    output.write(header.encode())

    def format_event_code(cd):
        return str(cd).zfill(3)

    for meter in meters:
        for event in events:
            e_name = event.get('name')
            for cat in event.get('categories', []):
                category_data = EVENT_DATA.get(e_name, {}).get('Category', {})
                occ_cd_raw = category_data.get("Occurence", ["000"])[0]
                rest_cd_raw = category_data.get("Restoration", ["000"])[0] if "Restoration" in category_data else "000"
                occ_cd = format_event_code(occ_cd_raw)
                rest_cd = format_event_code(rest_cd_raw)

                t_values_occ = [(p['name'], round(random.uniform(safe_float(p.get('min'), 0), safe_float(p.get('max'), 100)), 2)) for p in params]
                t_values_rest = [(p['name'], round(random.uniform(safe_float(p.get('min'), 0), safe_float(p.get('max'), 100)), 2)) for p in params]

                output.write(build_combined_line(meter, occ_cd, occ_time.strftime('%d-%m-%Y %H:%M:%S'), occ_time.strftime('%d-%m-%Y %H:%M:%S'), t_values_occ).encode())
                output.write(build_combined_line(meter, rest_cd, rest_time.strftime('%d-%m-%Y %H:%M:%S'), rest_time.strftime('%d-%m-%Y %H:%M:%S'), t_values_rest).encode())
    
    return output

def generate_random_values_data(data):
    """Generates and returns a BytesIO stream for non-event data with incremental logic for 'Energy'."""
    meters = [m.strip() for m in data.get('meters', '').split(',') if m.strip()]
    params = data.get('params', [])
    param_type = data.get('param_type', '').lower()
    
    def parse_date(s):
        """Parses a date string from the UI, supporting two formats."""
        for fmt in ('%Y-%m-%dT%H:%M', '%Y-%m-%d'):
            try:
                return datetime.strptime(s, fmt)
            except ValueError:
                continue
        raise ValueError(f"Invalid date format: {s}")

    start_date = parse_date(data['start_date'])
    end_date = parse_date(data['end_date'])
    interval = data.get('interval', '15')

    if param_type == 'instant':
        try:
            frequency = int(interval)
            interval_min = 1440 / frequency
        except (ValueError, ZeroDivisionError):
            interval_min = 15
    elif interval == "monthly":
        interval_min = 1440
    else:
        try:
            interval_min = int(interval)
        except (ValueError, TypeError):
            interval_min = 15

    header_map = {
        "interval": "METER_NO~ALT_DEVICE_ID~END_TIME~PARAM_NAME~PARAM_VALUE~FLAGS\n",
        "register": "METER_NO~ALT_DEVICE_ID~DATETIME~DEMAND_PEAK_TIME~PARAM_NAME~PARAM_VALUE~FLAGS\n",
        "instant": "Equipment_ID~Alt_Equipment_ID~Snapshot_CD~SnapshotTime~Snapshot_Values\n"
    }

    output = BytesIO()
    output.write(header_map.get(param_type, "DATA\n").encode())

    current = start_date
    while current <= end_date:
        for meter in meters:
            t_values = []
            for p in params:
                pname = p['name']
                uom_cat = p.get('uom_category', '').lower()
                min_v = safe_float(p.get('min'), 0)
                max_v = safe_float(p.get('max'), 100)
                step = safe_float(p.get('step'), 0)

                key = f"{meter}_{pname}"
                
                if uom_cat == "energy":
                    # Use the global state for incremental values
                    if key not in INCREMENTAL_STATE:
                        val = min_v
                    else:
                        val = INCREMENTAL_STATE[key] + step
                    
                    if val > max_v:
                        val = max_v
                    
                    # Update the global state
                    INCREMENTAL_STATE[key] = round(val, 2)
                else:
                    val = round(random.uniform(min_v, max_v), 2)

                if param_type == "register":
                    t_values.append(f"{meter}~~{current.strftime('%d-%m-%Y 00:00:00')}~00:00:00~{pname}~{val}~1\n".encode())
                elif param_type == "interval":
                    t_values.append(f"{meter}~~{current.strftime('%d-%m-%Y %H:%M:%S')}~{pname}~{val}~1\n".encode())
                elif param_type == "instant":
                    t_values.append((pname, val))

            if param_type in ["register", "interval"]:
                for line in t_values:
                    output.write(line)
            elif param_type == "instant" and t_values:
                output.write(build_combined_line(
                    meter, '001',
                    current.strftime('%d-%m-%Y %H:%M:%S'), '',
                    t_values
                ).encode())

        if param_type == "register" and interval == "monthly":
            month = current.month + 1
            year = current.year + (month - 1) // 12
            month = (month - 1) % 12 + 1
            current = datetime(year, month, 1)
        elif param_type == "register":
            current += timedelta(days=1)
        else:
            current += timedelta(minutes=interval_min)
    
    return output

@app.route('/reset_state', methods=['POST'])
def reset_state():
    """Resets the global incremental state."""
    global INCREMENTAL_STATE
    INCREMENTAL_STATE = {}
    return jsonify({"status": "success", "message": "Incremental state has been reset."})

@app.route('/generate_data', methods=['POST'])
def generate_data():
    """
    Generates data based on user input and returns it as a downloadable file,
    calling the appropriate function based on the data type.
    """
    data = request.json
    param_type = data.get('param_type', '').lower()
    
    if param_type == "event":
        output = generate_event_data(data)
        type_tag = "Event"
    else:
        output = generate_random_values_data(data)
        type_tag = param_type.capitalize() if param_type in ["register", "interval", "instant"] else "Data"

    # Prepare the response for download
    output.seek(0)
    timestamp = datetime.now().strftime('%Y%m%d%H%M%S')
    filename = f"{type_tag}Profile_{timestamp}.txt"
    
    response_data = {
        'filename': filename,
        'data': output.getvalue().decode('utf-8')
    }

    return jsonify(response_data)

if __name__ == '__main__':
    app.run(debug=True, port=5001)

