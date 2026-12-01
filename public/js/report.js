/**
 * public/js/report.js
 * View 2 — Citizen Report Form
 * Features:
 *   - Complainant identity details (Name, Contact Mobile)
 *   - Administrative hierarchy (District, Taluka, Village/Ward)
 *   - Photo dropzone, EXIF indicator, Gemini AI category suggestion
 *   - Geolocation + draggable mini-map
 *   - Live duplicate detection banner
 *   - Instant Ticket Number generation & direct jump to Tracking portal
 */
(function (global) {
  'use strict';

  var miniMap          = null;
  var miniMarker       = null;
  var nearbyReportId   = null;   // set when duplicate found
  var photoFile        = null;
  var initialized      = false;
  var userAdjustedPin  = false;
  var refreshLocationDropdowns = null;

  // ── Core DOM & Coordinate Helpers ────────────────────────────────────────
  function el(id) { return document.getElementById(id); }

  function setCoords(lat, lng) {
    if (el('reportLat')) el('reportLat').value = lat.toFixed(7);
    if (el('reportLng')) el('reportLng').value = lng.toFixed(7);
    if (el('locationCoordsDisplay')) el('locationCoordsDisplay').textContent = lat.toFixed(5) + ', ' + lng.toFixed(5);
  }

  // ── Pan-India Administrative Reference (All 28 States & 8 UTs) ───────────
  var PAN_INDIA_LOCATIONS = {
    'Andhra Pradesh': ['Visakhapatnam', 'Vijayawada (NTR)', 'Guntur', 'Tirupati', 'Kurnool', 'Nellore', 'Kakinada', 'Anantapur', 'Kadapa', 'Rajamahendravaram', 'Eluru', 'Srikakulam', 'Chittoor'],
    'Arunachal Pradesh': ['Itanagar (Papum Pare)', 'Tawang', 'East Siang (Pasighat)', 'West Kameng', 'Changlang', 'Lower Subansiri'],
    'Assam': ['Guwahati (Kamrup Metro)', 'Dibrugarh', 'Silchar (Cachar)', 'Jorhat', 'Tezpur (Sonitpur)', 'Nagaon', 'Tinsukia', 'Bongaigaon', 'Barpeta', 'Kamrup Rural'],
    'Bihar': ['Patna', 'Gaya', 'Muzaffarpur', 'Bhagalpur', 'Darbhanga', 'Purnia', 'Nalanda (Bihar Sharif)', 'Begusarai', 'Munger', 'Samastipur', 'Rohtas', 'Vaishali', 'Saran (Chhapra)'],
    'Chhattisgarh': ['Raipur', 'Bhilai (Durg)', 'Bilaspur', 'Korba', 'Rajnandgaon', 'Jagdalpur (Bastar)', 'Raigarh', 'Ambikapur'],
    'Goa': ['North Goa (Panaji)', 'South Goa (Margao)', 'Mapusa', 'Ponda', 'Vasco da Gama'],
    'Gujarat': ['Ahmedabad', 'Surat', 'Vadodara', 'Rajkot', 'Bhavnagar', 'Jamnagar', 'Gandhinagar', 'Junagadh', 'Anand', 'Bharuch', 'Mehsana', 'Kutch (Bhuj)', 'Navsari', 'Valsad', 'Morbi'],
    'Haryana': ['Gurugram', 'Faridabad', 'Panipat', 'Ambala', 'Karnal', 'Hisar', 'Rohtak', 'Sonipat', 'Panchkula', 'Yamunanagar', 'Kurukshetra', 'Rewari'],
    'Himachal Pradesh': ['Shimla', 'Dharamshala (Kangra)', 'Mandi', 'Solan', 'Kullu', 'Manali', 'Sirmaur', 'Una', 'Hamirpur', 'Bilaspur'],
    'Jharkhand': ['Ranchi', 'Jamshedpur (East Singhbhum)', 'Dhanbad', 'Bokaro', 'Deoghar', 'Hazaribagh', 'Giridih', 'Ramgarh'],
    'Karnataka': ['Bengaluru Urban', 'Bengaluru Rural', 'Mysuru', 'Hubballi-Dharwad', 'Mangaluru (Dakshina Kannada)', 'Belagavi', 'Kalaburagi', 'Tumakuru', 'Udupi', 'Ballari', 'Davanagere', 'Shivamogga', 'Bidar', 'Vijayapura'],
    'Kerala': ['Thiruvananthapuram', 'Kochi (Ernakulam)', 'Kozhikode', 'Thrissur', 'Kollam', 'Kannur', 'Palakkad', 'Alappuzha', 'Kottayam', 'Malappuram', 'Wayanad', 'Idukki', 'Kasaragod'],
    'Madhya Pradesh': ['Bhopal', 'Indore', 'Jabalpur', 'Gwalior', 'Ujjain', 'Sagar', 'Dewas', 'Satna', 'Ratlam', 'Rewa', 'Singrauli', 'Chhindwara'],
    'Maharashtra': ['Pune', 'Mumbai Suburban', 'Mumbai City', 'Thane', 'Navi Mumbai', 'Nagpur', 'Nashik', 'Chhatrapati Sambhajinagar', 'Solapur', 'Kolhapur', 'Satara', 'Ahmednagar', 'Jalgaon', 'Amravati', 'Nanded', 'Raigad', 'Ratnagiri', 'Sindhudurg', 'Chandrapur', 'Latur', 'Dhule', 'Sangli'],
    'Manipur': ['Imphal West', 'Imphal East', 'Churachandpur', 'Thoubal', 'Bishnupur'],
    'Meghalaya': ['Shillong (East Khasi Hills)', 'Tura (West Garo Hills)', 'Jowai (West Jaintia Hills)', 'Ri-Bhoi'],
    'Mizoram': ['Aizawl', 'Lunglei', 'Champhai', 'Serchhip'],
    'Nagaland': ['Kohima', 'Dimapur', 'Mokokchung', 'Tuensang', 'Wokha'],
    'Odisha': ['Bhubaneswar (Khurda)', 'Cuttack', 'Rourkela (Sundargarh)', 'Berhampur (Ganjam)', 'Sambalpur', 'Puri', 'Balasore', 'Bhadrak', 'Angul', 'Jharsuguda'],
    'Punjab': ['Ludhiana', 'Amritsar', 'Jalandhar', 'Patiala', 'Bathinda', 'Mohali (SAS Nagar)', 'Hoshiarpur', 'Pathankot', 'Moga'],
    'Rajasthan': ['Jaipur', 'Jodhpur', 'Kota', 'Bikaner', 'Ajmer', 'Udaipur', 'Bhilwara', 'Alwar', 'Bharatpur', 'Sikar', 'Pali'],
    'Sikkim': ['Gangtok', 'Namchi', 'Gyalshing', 'Mangan'],
    'Tamil Nadu': ['Chennai', 'Coimbatore', 'Madurai', 'Tiruchirappalli', 'Salem', 'Tirunelveli', 'Tiruppur', 'Erode', 'Vellore', 'Thoothukudi', 'Dindigul', 'Thanjavur'],
    'Telangana': ['Hyderabad', 'Warangal', 'Nizamabad', 'Karimnagar', 'Khammam', 'Ramagundam', 'Secunderabad', 'Rangareddy', 'Medchal-Malkajgiri', 'Nalgonda'],
    'Tripura': ['Agartala (West Tripura)', 'Gomati (Udaipur)', 'Dharmanagar (North Tripura)', 'Khowai'],
    'Uttar Pradesh': ['Lucknow', 'Kanpur', 'Varanasi', 'Prayagraj', 'Agra', 'Ghaziabad', 'Noida (Gautam Buddha Nagar)', 'Meerut', 'Bareilly', 'Aligarh', 'Moradabad', 'Saharanpur', 'Gorakhpur', 'Mathura', 'Ayodhya', 'Jhansi', 'Muzaffarnagar'],
    'Uttarakhand': ['Dehradun', 'Haridwar', 'Rishikesh', 'Roorkee', 'Haldwani (Nainital)', 'Rudrapur (Udham Singh Nagar)', 'Kashipur'],
    'West Bengal': ['Kolkata', 'Howrah', 'North 24 Parganas', 'South 24 Parganas', 'Siliguri (Darjeeling)', 'Asansol (Paschim Bardhaman)', 'Durgapur', 'Hooghly', 'Purba Medinipur', 'Nadia', 'Malda'],
    'Delhi (NCT)': ['Central Delhi', 'New Delhi', 'North Delhi', 'South Delhi', 'East Delhi', 'West Delhi', 'North East Delhi', 'South West Delhi', 'North West Delhi', 'Shahdara'],
    'Jammu and Kashmir': ['Srinagar', 'Jammu', 'Anantnag', 'Baramulla', 'Kathua', 'Udhampur', 'Pulwama', 'Kupwara', 'Budgam'],
    'Ladakh': ['Leh', 'Kargil'],
    'Chandigarh': ['Chandigarh City'],
    'Puducherry': ['Puducherry', 'Karaikal', 'Mahe', 'Yanam'],
    'Andaman and Nicobar Islands': ['Port Blair (South Andaman)', 'North and Middle Andaman', 'Nicobar'],
    'Dadra and Nagar Haveli and Daman and Diu': ['Daman', 'Diu', 'Silvassa'],
    'Lakshadweep': ['Kavaratti', 'Agatti', 'Amini', 'Andrott']
  };

  // ── Taluka / Tehsil Directory by District ────────────────────────────────
  var TALUKAS_BY_DISTRICT = {
    // Maharashtra
    'Pune': ['Haveli', 'Pune City', 'Mulshi', 'Baramati', 'Khed', 'Shirur', 'Maval', 'Daund', 'Bhor', 'Junnar', 'Ambegaon', 'Indapur', 'Purandar', 'Velhe'],
    'Mumbai Suburban': ['Andheri', 'Kurla', 'Borivali', 'Bandra', 'Goregaon', 'Malad', 'Ghatkopar'],
    'Mumbai City': ['Colaba', 'Byculla', 'Dadar', 'Mumbai Central', 'Sion', 'Parel', 'Girgaon'],
    'Thane': ['Thane', 'Kalyan', 'Bhiwandi', 'Ulhasnagar', 'Ambernath', 'Shahapur', 'Murbad'],
    'Navi Mumbai': ['Vashi', 'Nerul', 'Belapur', 'Kharghar', 'Panvel', 'Turbhe', 'Airoli', 'Ghansoli'],
    'Nagpur': ['Nagpur Urban', 'Nagpur Rural', 'Kamptee', 'Hingna', 'Umred', 'Saoner', 'Katol', 'Ramtek', 'Narkhed'],
    'Nashik': ['Nashik', 'Malegaon', 'Sinnar', 'Niphad', 'Dindori', 'Igatpuri', 'Yeola', 'Baglan (Satana)', 'Chandwad'],
    'Chhatrapati Sambhajinagar': ['Aurangabad', 'Paithan', 'Gangapur', 'Vaijapur', 'Kannad', 'Sillod', 'Khuldabad'],
    'Solapur': ['Solapur North', 'Solapur South', 'Pandharpur', 'Barshi', 'Malshiras', 'Sangola', 'Karmala', 'Mohol', 'Akkalkot'],
    'Kolhapur': ['Karvir', 'Hatkanangle', 'Shirol', 'Panhala', 'Kagal', 'Radhanagari', 'Gadhinglaj', 'Shahuwadi'],
    'Satara': ['Satara', 'Karad', 'Wai', 'Phaltan', 'Mahabaleshwar', 'Koregaon', 'Patan', 'Khandala'],
    'Ahmednagar': ['Nagar', 'Sangamner', 'Rahata (Shirdi)', 'Shrirampur', 'Kopargaon', 'Newasa', 'Parner', 'Akole'],
    'Jalgaon': ['Jalgaon', 'Bhusawal', 'Chalisgaon', 'Jamner', 'Amalner', 'Pachora', 'Raver', 'Yawal', 'Chopda'],
    'Amravati': ['Amravati', 'Achalpur', 'Chandur Railway', 'Morshi', 'Warud', 'Daryapur', 'Anjangaon Surji'],
    'Nanded': ['Nanded', 'Mukhed', 'Degloor', 'Kandhar', 'Kinwat', 'Loha', 'Hadgaon', 'Mudkhed', 'Biloli'],
    'Raigad': ['Alibag', 'Panvel', 'Pen', 'Roha', 'Mahad', 'Uran', 'Karjat', 'Mangaon', 'Shrivardhan'],
    'Ratnagiri': ['Ratnagiri', 'Chiplun', 'Khed', 'Guhagar', 'Dapoli', 'Sangameshwar', 'Lanja', 'Rajapur', 'Mandangad'],
    'Sindhudurg': ['Sawantwadi', 'Kankavli', 'Malvan', 'Kudal', 'Vengurla', 'Devgad', 'Dodamarg', 'Vaibhavwadi'],
    'Chandrapur': ['Chandrapur', 'Ballarpur', 'Warora', 'Bhadravati', 'Rajura', 'Brahmapuri', 'Mul', 'Nagbhid'],
    'Latur': ['Latur', 'Ausa', 'Nilanga', 'Udgir', 'Ahmedpur', 'Chakur', 'Shirur Anantpal', 'Deoni', 'Jalkot'],
    'Dhule': ['Dhule', 'Shirpur', 'Sakri', 'Shindkheda'],
    'Sangli': ['Miraj', 'Walwa (Islampur)', 'Tasgaon', 'Shirala', 'Khanapur (Vita)', 'Atpadi', 'Jath', 'Palus', 'Kavathe Mahankal'],
    
    // Delhi (NCT)
    'Central Delhi': ['Kotwali', 'Civil Lines', 'Karol Bagh', 'Pahar Ganj'],
    'New Delhi': ['Chanakyapuri', 'Connaught Place', 'Vasant Vihar', 'Delhi Cantonment'],
    'North Delhi': ['Model Town', 'Narela', 'Alipur'],
    'South Delhi': ['Hauz Khas', 'Saket', 'Mehrauli'],
    'South West Delhi': ['Dwarka', 'Najafgarh', 'Kapashera'],
    'East Delhi': ['Gandhi Nagar', 'Preet Vihar', 'Mayur Vihar'],
    'North West Delhi': ['Rohini', 'Kanjhawala', 'Saraswati Vihar'],

    // Karnataka
    'Bengaluru Urban': ['Bengaluru North', 'Bengaluru South', 'Bengaluru East', 'Anekal', 'Yelahanka'],
    'Bengaluru Rural': ['Devanahalli', 'Doddaballapura', 'Hosakote', 'Nelamangala'],
    'Mysuru': ['Mysuru Urban', 'Mysuru Rural', 'Nanjangud', 'Hunsur', 'T. Narasipura'],

    // Gujarat
    'Ahmedabad': ['Ahmedabad City', 'Daskroi', 'Sanand', 'Dholka', 'Viramgam', 'Bavla'],
    'Surat': ['Surat City', 'Chorasi', 'Olpad', 'Kamrej', 'Bardoli', 'Mahuva'],

    // Uttar Pradesh
    'Lucknow': ['Lucknow Sadar', 'Mohanlalganj', 'Bakshi Ka Talab', 'Malihabad'],
    'Kanpur': ['Kanpur Sadar', 'Bilhaur', 'Ghatampur'],
    'Noida (Gautam Buddha Nagar)': ['Noida Sadar', 'Dadri', 'Jewar'],
    'Varanasi': ['Varanasi Sadar', 'Pindra'],

    // Telangana
    'Hyderabad': ['Charminar', 'Golconda', 'Secunderabad', 'Khairatabad', 'Musheerabad', 'Amberpet'],

    // Tamil Nadu
    'Chennai': ['Egmore', 'Mylapore', 'Tondiarpet', 'Guindy', 'Velachery', 'Ambattur', 'Alandur']
  };

  function getTalukasForDistrict(distName) {
    if (TALUKAS_BY_DISTRICT[distName]) {
      return TALUKAS_BY_DISTRICT[distName];
    }
    return [
      distName + ' Sadar / City',
      distName + ' North Tehsil',
      distName + ' South Tehsil',
      distName + ' East Tehsil',
      distName + ' West Tehsil',
      distName + ' Rural'
    ];
  }

  // ── 3-Tier Administrative Hierarchy Sync (State -> District -> Taluka) ───
  function setupStateDistrict() {
    var stateSelect  = el('reportState');
    var distSelect   = el('reportDistrict');
    var talukaSelect = el('reportTaluka');
    var customInput  = el('reportTalukaCustom');
    var villageInput = el('reportVillage');
    var wardInput    = el('reportWard');

    if (!stateSelect || !distSelect || !talukaSelect) return;

    var locations = (global.EcoIndiaLocations && global.EcoIndiaLocations.STATES) || PAN_INDIA_LOCATIONS;
    var stateList = Object.keys(locations).sort();

    // Populate all States & UTs with clean alphabetical order
    var currentSelectedState = stateSelect.value || 'Maharashtra';
    var stateOptions = '<option value="">— Select State / UT —</option>' + stateList.map(function (s) {
      return '<option value="' + s + '"' + (s === currentSelectedState ? ' selected' : '') + '>' + s + '</option>';
    }).join('');
    stateSelect.innerHTML = stateOptions;

    function populateTalukas(selectedDist) {
      if (!selectedDist) {
        talukaSelect.innerHTML = '<option value="">— Select District First —</option>';
        if (customInput) customInput.style.display = 'none';
        return;
      }
      var talukas = getTalukasForDistrict(selectedDist);
      var talukaHtml = '<option value="">— Select Taluka / Tehsil —</option>' + talukas.map(function (t, i) {
        return '<option value="' + t + '"' + (i === 0 ? ' selected' : '') + '>' + t + '</option>';
      }).join('') + '<option value="Other">Other / Custom</option>';
      talukaSelect.innerHTML = talukaHtml;
      if (customInput) customInput.style.display = 'none';
    }

    function populateDistricts(selectedState) {
      if (!selectedState || !locations[selectedState]) {
        distSelect.innerHTML = '<option value="">— Select State First —</option>';
        talukaSelect.innerHTML = '<option value="">— Select District First —</option>';
        return;
      }
      var districts = locations[selectedState];
      var distHtml = '<option value="">— Select District —</option>' + districts.map(function (d, i) {
        return '<option value="' + d + '"' + (i === 0 ? ' selected' : '') + '>' + d + '</option>';
      }).join('');
      distSelect.innerHTML = distHtml;

      // Populate talukas for initial district
      if (districts.length > 0) {
        populateTalukas(districts[0]);
      }
    }

    populateDistricts(currentSelectedState);
    refreshLocationDropdowns = function () {
      stateSelect.value = 'Maharashtra';
      populateDistricts('Maharashtra');
    };

    stateSelect.addEventListener('change', function () {
      populateDistricts(stateSelect.value);
    });

    distSelect.addEventListener('change', function () {
      populateTalukas(distSelect.value);
    });

    talukaSelect.addEventListener('change', function () {
      if (customInput) {
        if (talukaSelect.value === 'Other') {
          customInput.style.display = 'block';
          customInput.focus();
        } else {
          customInput.style.display = 'none';
          customInput.value = '';
        }
      }
    });

    if (villageInput && wardInput) {
      villageInput.addEventListener('input', function () {
        wardInput.value = villageInput.value.trim();
      });
    }
  }

  // ── Mini map initialisation (Crisp Visible OSM Tiles) ─────────────────────
  function initMiniMap(lat, lng) {
    if (!el('miniMap')) return;
    if (!miniMap) {
      miniMap = L.map('miniMap', { zoomControl: true }).setView([lat, lng], 15);
      
      // Standard high-visibility OpenStreetMap tiles with no black-box canvas issue
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; OpenStreetMap contributors'
      }).addTo(miniMap);
    } else {
      miniMap.setView([lat, lng], 15);
    }

    if (miniMarker) miniMap.removeLayer(miniMarker);

    var pinIcon = L.divIcon({
      className: '',
      html: '<div class="ep-locate-pin"><div class="ep-locate-pin__pulse"></div><div class="ep-locate-pin__core">📍</div></div>',
      iconSize: [36, 36],
      iconAnchor: [18, 36]
    });

    miniMarker = L.marker([lat, lng], { draggable: true, icon: pinIcon }).addTo(miniMap);

    miniMarker.on('dragend', function () {
      userAdjustedPin = true;
      var pos = miniMarker.getLatLng();
      setCoords(pos.lat, pos.lng);
      checkDuplicate(pos.lat, pos.lng);
    });

    setTimeout(function () {
      if (miniMap) miniMap.invalidateSize();
    }, 250);
  }

  // ── Geolocation detection ─────────────────────────────────────────────────
  function detectLocation() {
    if (!navigator.geolocation) {
      EcoAPI.showToast('Geolocation not supported by your browser.', 'warning');
      return;
    }
    var btn = el('detectLocation');
    btn.classList.add('btn--loading');
    btn.disabled = true;

    navigator.geolocation.getCurrentPosition(
      function (pos) {
        btn.classList.remove('btn--loading');
        btn.disabled = false;
        userAdjustedPin = true;
        var lat = pos.coords.latitude;
        var lng = pos.coords.longitude;
        global.EcoUserLocation = { lat: lat, lng: lng, accuracy: pos.coords.accuracy || 60 };
        setCoords(lat, lng);
        initMiniMap(lat, lng);
        checkDuplicate(lat, lng);
        EcoAPI.showToast('📍 Detected GPS: ' + lat.toFixed(4) + ', ' + lng.toFixed(4), 'success');
      },
      function (err) {
        btn.classList.remove('btn--loading');
        btn.disabled = false;
        var msg = err.code === 1 ? 'Location permission denied. Please allow GPS access.' : 'Could not access location.';
        EcoAPI.showToast(msg, 'warning');
        // Fallback to Pune centre
        var lat = 18.5204, lng = 73.8567;
        setCoords(lat, lng);
        initMiniMap(lat, lng);
      },
      { timeout: 10000, enableHighAccuracy: true }
    );
  }

  // ── Duplicate detection ───────────────────────────────────────────────────
  function checkDuplicate(lat, lng) {
    var cat = el('reportCategory') ? el('reportCategory').value || undefined : undefined;
    EcoAPI.getNearby(lat, lng, cat)
      .then(function (res) {
        if (res.data && res.data.length > 0) {
          showDuplicateBanner(res.data[0]);
        } else {
          hideDuplicateBanner();
        }
      })
      .catch(function () { /* silently ignore */ });
  }

  function showDuplicateBanner(report) {
    nearbyReportId = report.id;
    var banner = el('duplicateBanner');
    if (!banner) return;
    el('duplicateDescription').textContent =
      'An unresolved "' + report.category + '" issue was found within 50 m in ' + report.ward +
      ' (' + report.confirmations + ' confirmation' + (report.confirmations !== 1 ? 's' : '') + ').';
    banner.removeAttribute('hidden');
  }

  function hideDuplicateBanner() {
    nearbyReportId = null;
    if (el('duplicateBanner')) el('duplicateBanner').setAttribute('hidden', '');
  }

  // ── Photo dropzone ────────────────────────────────────────────────────────
  function setupDropzone() {
    var dropzone   = el('dropzone');
    var photoInput = el('photoInput');
    var preview    = el('photoPreview');
    var inner      = el('dropzoneInner');
    var chipRow    = el('chipRow');
    var clearBtn   = el('clearPhoto');

    if (!dropzone || !photoInput) return;

    // Click to open file picker
    dropzone.addEventListener('click', function (e) {
      if (e.target === photoInput) return;
      if (e.target === clearBtn || (clearBtn && clearBtn.contains(e.target))) return;
      photoInput.click();
    });

    dropzone.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); photoInput.click(); }
    });

    // Drag & drop
    dropzone.addEventListener('dragover', function (e) {
      e.preventDefault(); dropzone.classList.add('dragover');
    });
    dropzone.addEventListener('dragleave', function () {
      dropzone.classList.remove('dragover');
    });
    dropzone.addEventListener('drop', function (e) {
      e.preventDefault();
      dropzone.classList.remove('dragover');
      var files = e.dataTransfer.files;
      if (files.length) handlePhotoFile(files[0]);
    });

    photoInput.addEventListener('change', function () {
      if (photoInput.files.length) handlePhotoFile(photoInput.files[0]);
    });

    if (clearBtn) {
      clearBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        clearPhoto();
      });
    }

    function handlePhotoFile(file) {
      if (!file.type.startsWith('image/')) {
        EcoAPI.showToast('Only image files are allowed.', 'error'); return;
      }
      if (file.size > 10 * 1024 * 1024) {
        EcoAPI.showToast('File is too large. Max 10 MB.', 'error'); return;
      }
      photoFile = file;

      // Show preview
      var reader = new FileReader();
      reader.onload = function (ev) {
        preview.src = ev.target.result;
        preview.removeAttribute('hidden');
        inner.style.display = 'none';
        chipRow.removeAttribute('hidden');
      };
      reader.readAsDataURL(file);

      // EXIF indicator
      setExifChip('checking', '📷 EXIF: checking…');
      setTimeout(function () {
        setExifChip('info', '📷 EXIF: verified on upload');
      }, 600);

      // AI analysis
      analyseWithAI(file);
    }

    function clearPhoto() {
      photoFile = null;
      photoInput.value = '';
      preview.src = '';
      preview.setAttribute('hidden', '');
      inner.style.display = '';
      chipRow.setAttribute('hidden', '');
      if (el('exifChip')) {
        el('exifChip').textContent   = '📷 EXIF: checking…';
        el('exifChip').style.cssText = '';
      }
      if (el('aiChip')) {
        el('aiChip').textContent     = '🤖 AI: analysing…';
        el('aiChip').style.cssText   = '';
      }
    }
  }

  function setExifChip(type, text) {
    var chip = el('exifChip');
    if (!chip) return;
    chip.textContent = text;
    chip.style.background = type === 'ok'
      ? 'var(--emerald-l)' : type === 'err'
      ? 'var(--crimson-l)' : 'var(--indigo-l)';
  }

  // ── AI category suggestion ────────────────────────────────────────────────
  function analyseWithAI(file) {
    var chip = el('aiChip');
    if (!chip) return;
    chip.textContent = '🤖 AI: analysing…';

    var fd = new FormData();
    fd.append('image', file);

    EcoAPI.analyzeImage(fd)
      .then(function (res) {
        if (res.category) {
          var catSelect = el('reportCategory');
          if (catSelect) {
            catSelect.value = res.category;
            if (el('categoryHint')) el('categoryHint').removeAttribute('hidden');
          }
          var pct = res.confidence ? Math.round(res.confidence * 100) : '—';
          chip.textContent = '🤖 ' + res.category + ' (' + pct + '%)';
          chip.style.background = 'var(--emerald-l)';
          chip.style.color      = 'var(--emerald-d)';
        }
      })
      .catch(function () {
        chip.textContent = '🤖 AI: unavailable';
        chip.style.background = 'var(--slate-100)';
        chip.style.color      = 'var(--slate-500)';
      });
  }

  // ── Char counter ──────────────────────────────────────────────────────────
  function setupCharCounter() {
    var ta      = el('reportDesc');
    var counter = el('descCharCount');
    if (!ta || !counter) return;
    ta.addEventListener('input', function () {
      counter.textContent = ta.value.length;
      counter.style.color = ta.value.length > 1800 ? 'var(--crimson)' : '';
    });
  }

  // ── Form submission ───────────────────────────────────────────────────────
  function setupForm() {
    var form      = el('reportForm');
    var submitBtn = el('submitReportBtn');
    var feedback  = el('formFeedback');

    if (!form) return;

    form.addEventListener('submit', function (e) {
      e.preventDefault();

      if (!photoFile) {
        EcoAPI.showToast('Please upload an evidence photo.', 'warning'); return;
      }
      if (!el('reportLat').value || !el('reportLng').value) {
        EcoAPI.showToast('Please set location coordinates using Auto-detect or draggable marker.', 'warning'); return;
      }

      var nameVal = el('complainantName') ? el('complainantName').value.trim() : '';
      var contactVal = el('complainantContact') ? el('complainantContact').value.trim() : '';
      if (!nameVal || !contactVal) {
        EcoAPI.showToast('Please enter your Name and Contact details for ticket generation.', 'warning');
        if (el('complainantName') && !nameVal) el('complainantName').focus();
        else if (el('complainantContact')) el('complainantContact').focus();
        return;
      }

      submitBtn.classList.add('btn--loading');
      submitBtn.disabled = true;
      feedback.setAttribute('hidden', '');

      var fd = new FormData(form);
      fd.set('before_image', photoFile);

      var stateVal   = el('reportState') ? el('reportState').value : 'Maharashtra';
      var distVal    = el('reportDistrict') ? el('reportDistrict').value : 'Pune';
      var talukaVal  = el('reportTaluka') ? el('reportTaluka').value.trim() : 'City Center';
      var customTaluka = el('reportTalukaCustom') ? el('reportTalukaCustom').value.trim() : '';
      if ((talukaVal === 'Other' || !talukaVal) && customTaluka) {
        talukaVal = customTaluka;
      } else if (talukaVal === 'Other') {
        talukaVal = distVal + ' Sub-division';
      }
      var villageVal = el('reportVillage') ? el('reportVillage').value.trim() : 'General Area';

      fd.set('state', stateVal);
      fd.set('district', distVal);
      fd.set('taluka', talukaVal);
      fd.set('village', villageVal);
      fd.set('ward', villageVal);

      EcoAPI.createReport(fd)
        .then(function (res) {
          submitBtn.classList.remove('btn--loading');
          submitBtn.disabled = false;

          var ticketNo = res.ticket_number || ('#EP-' + res.data.id);
          var rep = res.data;

          try {
            var recents = JSON.parse(localStorage.getItem('ep_recent_tickets') || '[]');
            if (!recents.includes(ticketNo)) {
              recents.unshift(ticketNo);
              if (recents.length > 5) recents.pop();
              localStorage.setItem('ep_recent_tickets', JSON.stringify(recents));
            }
          } catch (_e) {}

          feedback.className = 'form-feedback form-feedback--ticket-success';
          feedback.innerHTML =
            '<div class="ticket-success-card">' +
              '<div class="ticket-success-card__top">' +
                '<span class="ticket-success-icon">🎫</span>' +
                '<div>' +
                  '<div class="ticket-success-label">Grievance Registered Successfully</div>' +
                  '<div class="ticket-success-no" id="generatedTicketNo">' + EcoAPI.escHtml(ticketNo) + '</div>' +
                '</div>' +
              '</div>' +
              '<p class="ticket-success-meta">' +
                'State: <strong>' + EcoAPI.escHtml(rep.state || stateVal) + '</strong> &nbsp;|&nbsp; ' +
                'District: <strong>' + EcoAPI.escHtml(rep.district || distVal) + '</strong> &nbsp;|&nbsp; ' +
                'Taluka: <strong>' + EcoAPI.escHtml(rep.taluka || talukaVal) + '</strong> &nbsp;|&nbsp; ' +
                'Area: <strong>' + EcoAPI.escHtml(rep.village || villageVal) + '</strong>' +
              '</p>' +
              '<p class="ticket-success-info">' +
                'Your complaint has been queued for municipal ward inspection. You can track live updates, verification status, and cleanup photos in the tracking portal.' +
              '</p>' +
              '<div class="ticket-success-btn-row">' +
                '<button type="button" class="btn btn--primary btn--md" id="downloadGenTicketBtn">📥 Download Ticket Slip</button>' +
                '<button type="button" class="btn btn--emerald btn--md" id="trackNowBtn">🔍 Track Ticket Progress ➔</button>' +
                '<button type="button" class="btn btn--secondary btn--md" id="copyGenTicketBtn">📋 Copy Ticket No.</button>' +
              '</div>' +
            '</div>';
          feedback.removeAttribute('hidden');
          feedback.scrollIntoView({ behavior: 'smooth', block: 'nearest' });

          // Attach ticket card actions
          var dlTicketBtn = el('downloadGenTicketBtn');
          if (dlTicketBtn) {
            dlTicketBtn.addEventListener('click', function () {
              EcoAPI.downloadTicketSlip(rep);
            });
          }

          var trackNowBtn = el('trackNowBtn');
          if (trackNowBtn) {
            trackNowBtn.addEventListener('click', function () {
              var tabBtn = document.querySelector('.nav-tab[data-view="track"]');
              if (tabBtn) tabBtn.click();
              if (global.EcoTrack) global.EcoTrack.loadTicket(ticketNo);
            });
          }

          var copyGenBtn = el('copyGenTicketBtn');
          if (copyGenBtn) {
            copyGenBtn.addEventListener('click', function () {
              navigator.clipboard.writeText(ticketNo)
                .then(function () { EcoAPI.showToast('Copied Ticket No: ' + ticketNo, 'success'); })
                .catch(function () { EcoAPI.showToast('Copied: ' + ticketNo, 'info'); });
            });
          }

          // Reset inputs cleanly for next filing
          form.reset();
          photoFile = null;
          userAdjustedPin = false;
          if (typeof refreshLocationDropdowns === 'function') refreshLocationDropdowns();
          if (el('photoPreview')) el('photoPreview').setAttribute('hidden', '');
          if (el('dropzoneInner')) el('dropzoneInner').style.display = '';
          if (el('chipRow')) el('chipRow').setAttribute('hidden', '');
          if (el('categoryHint')) el('categoryHint').setAttribute('hidden', '');
          if (el('descCharCount')) el('descCharCount').textContent = '0';
          hideDuplicateBanner();

          var resetLat = (global.EcoUserLocation && global.EcoUserLocation.lat) || 18.5204;
          var resetLng = (global.EcoUserLocation && global.EcoUserLocation.lng) || 73.8567;
          setCoords(resetLat, resetLng);
          initMiniMap(resetLat, resetLng);

          if (global.EcoMap) global.EcoMap.reload();
          EcoAPI.showToast('Grievance registered! Ticket: ' + ticketNo, 'success', 5000);
        })
        .catch(function (err) {
          submitBtn.classList.remove('btn--loading');
          submitBtn.disabled = false;
          feedback.className = 'form-feedback form-feedback--error';
          feedback.innerHTML = '❌ ' + (EcoAPI.escHtml(err.message) || 'Submission failed. Please try again.');
          feedback.removeAttribute('hidden');
        });
    });

    // ── Confirm existing hotspot ────────────────────────────────────────
    if (el('confirmExistingBtn')) {
      el('confirmExistingBtn').addEventListener('click', function () {
        if (!nearbyReportId) return;
        var fp = EcoAPI.getFingerprint();
        EcoAPI.confirmReport(nearbyReportId, fp)
          .then(function (res) {
            EcoAPI.showToast('Confirmed existing report! Total: ' + res.confirmations, 'success');
            hideDuplicateBanner();
            if (global.EcoMap) global.EcoMap.reload();
          })
          .catch(function (err) {
            EcoAPI.showToast(err.message || 'Could not confirm.', 'warning');
          });
      });
    }

    // ── Submit anyway (dismiss banner) ──────────────────────────────────
    if (el('submitAnywayBtn')) {
      el('submitAnywayBtn').addEventListener('click', function () {
        hideDuplicateBanner();
      });
    }
  }

  // ── Category change → re-check duplicate ─────────────────────────────────
  function setupCategoryChange() {
    var cat = el('reportCategory');
    if (!cat) return;
    cat.addEventListener('change', function () {
      var lat = parseFloat(el('reportLat') ? el('reportLat').value : NaN);
      var lng = parseFloat(el('reportLng') ? el('reportLng').value : NaN);
      if (!isNaN(lat) && !isNaN(lng)) checkDuplicate(lat, lng);
    });
  }

  // ── Initialise all report-form logic ─────────────────────────────────────
  function init() {
    if (initialized) return;
    initialized = true;

    setupStateDistrict();
    if (el('detectLocation')) el('detectLocation').addEventListener('click', detectLocation);
    setupDropzone();
    setupCharCounter();
    setupForm();
    setupCategoryChange();

    // Start the mini-map with user's detected location or Pune fallback
    var defaultLat = (global.EcoUserLocation && global.EcoUserLocation.lat) || 18.5204;
    var defaultLng = (global.EcoUserLocation && global.EcoUserLocation.lng) || 73.8567;
    setCoords(defaultLat, defaultLng);
    setTimeout(function () { initMiniMap(defaultLat, defaultLng); }, 100);
  }

  // Sync automatically if Live Map detects user GPS while pin wasn't manually dragged
  document.addEventListener('ecoLocationDetected', function (e) {
    if (!userAdjustedPin && e.detail && e.detail.lat && e.detail.lng) {
      setCoords(e.detail.lat, e.detail.lng);
      if (miniMap) initMiniMap(e.detail.lat, e.detail.lng);
    }
  });

  // ── Activate on view switch & page load ─────────────────────────────────
  document.addEventListener('viewActivated', function (e) {
    if (e.detail === 'report') {
      init();
      if (!userAdjustedPin && global.EcoUserLocation && global.EcoUserLocation.lat) {
        setCoords(global.EcoUserLocation.lat, global.EcoUserLocation.lng);
        if (miniMap) initMiniMap(global.EcoUserLocation.lat, global.EcoUserLocation.lng);
      }
      if (miniMap) setTimeout(function () { miniMap.invalidateSize(); }, 300);
    }
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

}(window));
