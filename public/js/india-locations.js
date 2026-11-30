// public/js/india-locations.js
// Comprehensive Pan-India Administrative Dataset: All 28 States & 8 Union Territories

(function (global) {
  'use strict';

  var INDIA_STATES = {
    'Andhra Pradesh': [
      'Visakhapatnam', 'Vijayawada (NTR)', 'Guntur', 'Tirupati', 'Kurnool', 'Nellore',
      'Kakinada', 'Anantapur', 'Kadapa', 'Rajamahendravaram', 'Eluru', 'Srikakulam', 'Chittoor'
    ],
    'Arunachal Pradesh': [
      'Itanagar (Papum Pare)', 'Tawang', 'East Siang (Pasighat)', 'West Kameng', 'Changlang', 'Lower Subansiri'
    ],
    'Assam': [
      'Guwahati (Kamrup Metro)', 'Dibrugarh', 'Silchar (Cachar)', 'Jorhat', 'Tezpur (Sonitpur)',
      'Nagaon', 'Tinsukia', 'Bongaigaon', 'Barpeta', 'Kamrup Rural'
    ],
    'Bihar': [
      'Patna', 'Gaya', 'Muzaffarpur', 'Bhagalpur', 'Darbhanga', 'Purnia', 'Nalanda (Bihar Sharif)',
      'Begusarai', 'Munger', 'Samastipur', 'Rohtas', 'Vaishali', 'Saran (Chhapra)'
    ],
    'Chhattisgarh': [
      'Raipur', 'Bhilai (Durg)', 'Bilaspur', 'Korba', 'Rajnandgaon', 'Jagdalpur (Bastar)', 'Raigarh', 'Ambikapur'
    ],
    'Goa': [
      'North Goa (Panaji)', 'South Goa (Margao)', 'Mapusa', 'Ponda', 'Vasco da Gama'
    ],
    'Gujarat': [
      'Ahmedabad', 'Surat', 'Vadodara', 'Rajkot', 'Bhavnagar', 'Jamnagar', 'Gandhinagar',
      'Junagadh', 'Anand', 'Bharuch', 'Mehsana', 'Kutch (Bhuj)', 'Navsari', 'Valsad', 'Morbi'
    ],
    'Haryana': [
      'Gurugram', 'Faridabad', 'Panipat', 'Ambala', 'Karnal', 'Hisar', 'Rohtak',
      'Sonipat', 'Panchkula', 'Yamunanagar', 'Kurukshetra', 'Rewari'
    ],
    'Himachal Pradesh': [
      'Shimla', 'Dharamshala (Kangra)', 'Mandi', 'Solan', 'Kullu', 'Manali', 'Sirmaur', 'Una', 'Hamirpur', 'Bilaspur'
    ],
    'Jharkhand': [
      'Ranchi', 'Jamshedpur (East Singhbhum)', 'Dhanbad', 'Bokaro', 'Deoghar', 'Hazaribagh', 'Giridih', 'Ramgarh'
    ],
    'Karnataka': [
      'Bengaluru Urban', 'Bengaluru Rural', 'Mysuru', 'Hubballi-Dharwad', 'Mangaluru (Dakshina Kannada)',
      'Belagavi', 'Kalaburagi', 'Tumakuru', 'Udupi', 'Ballari', 'Davanagere', 'Shivamogga', 'Bidar', 'Vijayapura'
    ],
    'Kerala': [
      'Thiruvananthapuram', 'Kochi (Ernakulam)', 'Kozhikode', 'Thrissur', 'Kollam',
      'Kannur', 'Palakkad', 'Alappuzha', 'Kottayam', 'Malappuram', 'Wayanad', 'Idukki', 'Kasaragod'
    ],
    'Madhya Pradesh': [
      'Bhopal', 'Indore', 'Jabalpur', 'Gwalior', 'Ujjain', 'Sagar', 'Dewas', 'Satna',
      'Ratlam', 'Rewa', 'Singrauli', 'Chhindwara', 'Hoshangabad'
    ],
    'Maharashtra': [
      'Pune', 'Mumbai Suburban', 'Mumbai City', 'Thane', 'Navi Mumbai', 'Nagpur', 'Nashik',
      'Chhatrapati Sambhajinagar', 'Solapur', 'Kolhapur', 'Satara', 'Ahmednagar', 'Jalgaon',
      'Amravati', 'Nanded', 'Raigad', 'Ratnagiri', 'Sindhudurg', 'Chandrapur', 'Latur', 'Dhule', 'Sangli'
    ],
    'Manipur': [
      'Imphal West', 'Imphal East', 'Churachandpur', 'Thoubal', 'Bishnupur', 'Ukhrul'
    ],
    'Meghalaya': [
      'Shillong (East Khasi Hills)', 'Tura (West Garo Hills)', 'Jowai (West Jaintia Hills)', 'Ri-Bhoi'
    ],
    'Mizoram': [
      'Aizawl', 'Lunglei', 'Champhai', 'Kolasib', 'Serchhip'
    ],
    'Nagaland': [
      'Kohima', 'Dimapur', 'Mokokchung', 'Wokha', 'Mon', 'Chumoukedima'
    ],
    'Odisha': [
      'Bhubaneswar (Khurda)', 'Cuttack', 'Rourkela (Sundargarh)', 'Puri', 'Berhampur (Ganjam)',
      'Sambalpur', 'Balasore', 'Angul', 'Jajpur', 'Bhadrak'
    ],
    'Punjab': [
      'Ludhiana', 'Amritsar', 'Jalandhar', 'Patiala', 'Bathinda', 'Mohali (SAS Nagar)',
      'Hoshiarpur', 'Pathankot', 'Firozpur', 'Moga'
    ],
    'Rajasthan': [
      'Jaipur', 'Jodhpur', 'Kota', 'Udaipur', 'Bikaner', 'Ajmer', 'Bhilwara', 'Alwar',
      'Sikar', 'Bharatpur', 'Pali', 'Barmer', 'Sri Ganganagar'
    ],
    'Sikkim': [
      'Gangtok', 'Namchi', 'Geyzing', 'Mangan', 'Pakyong', 'Soreng'
    ],
    'Tamil Nadu': [
      'Chennai', 'Coimbatore', 'Madurai', 'Tiruchirappalli', 'Salem', 'Tirunelveli',
      'Tiruppur', 'Vellore', 'Erode', 'Kanchipuram', 'Thanjavur', 'Dindigul', 'Chengalpattu'
    ],
    'Telangana': [
      'Hyderabad', 'Medchal-Malkajgiri', 'Rangareddy', 'Warangal', 'Karimnagar',
      'Nizamabad', 'Khammam', 'Nalgonda', 'Ramagundam (Peddapalli)', 'Mahabubnagar'
    ],
    'Tripura': [
      'Agartala (West Tripura)', 'Gomati (Udaipur)', 'Unakoti (Kailashahar)', 'North Tripura', 'Dhalai'
    ],
    'Uttar Pradesh': [
      'Lucknow', 'Kanpur Nagar', 'Varanasi', 'Agra', 'Gautam Buddha Nagar (Noida)',
      'Ghaziabad', 'Prayagraj', 'Meerut', 'Bareilly', 'Aligarh', 'Gorakhpur',
      'Moradabad', 'Firozabad', 'Jhansi', 'Mathura', 'Ayodhya', 'Saharanpur'
    ],
    'Uttarakhand': [
      'Dehradun', 'Haridwar', 'Haldwani (Nainital)', 'Roorkee', 'Rishikesh', 'Rudrapur (Udham Singh Nagar)', 'Almora'
    ],
    'West Bengal': [
      'Kolkata', 'North 24 Parganas', 'South 24 Parganas', 'Howrah', 'Hooghly',
      'Paschim Bardhaman (Asansol/Durgapur)', 'Purba Bardhaman', 'Darjeeling', 'Siliguri (Jalpaiguri)',
      'Nadia', 'Murshidabad', 'Malda'
    ],
    // ── Union Territories ─────────────────────────────────────────────────────
    'Delhi (NCT)': [
      'New Delhi', 'Central Delhi', 'North Delhi', 'South Delhi', 'East Delhi', 'West Delhi',
      'North East Delhi', 'North West Delhi', 'South East Delhi', 'South West Delhi', 'Shahdara'
    ],
    'Jammu and Kashmir': [
      'Srinagar', 'Jammu', 'Anantnag', 'Baramulla', 'Udhampur', 'Kathua', 'Pulwama', 'Budgam'
    ],
    'Ladakh': [
      'Leh', 'Kargil'
    ],
    'Chandigarh': [
      'Chandigarh City'
    ],
    'Puducherry': [
      'Puducherry', 'Karaikal', 'Mahe', 'Yanam'
    ],
    'Andaman and Nicobar Islands': [
      'Port Blair (South Andaman)', 'North and Middle Andaman', 'Nicobar'
    ],
    'Dadra and Nagar Haveli and Daman and Diu': [
      'Daman', 'Diu', 'Silvassa'
    ],
    'Lakshadweep': [
      'Kavaratti', 'Agatti', 'Amini', 'Andrott'
    ]
  };

  // State code mapping for ticket generator (e.g. MH, DL, KA, UP, GJ ...)
  var STATE_CODES = {
    'Andhra Pradesh': 'AP', 'Arunachal Pradesh': 'AR', 'Assam': 'AS', 'Bihar': 'BR',
    'Chhattisgarh': 'CG', 'Goa': 'GA', 'Gujarat': 'GJ', 'Haryana': 'HR',
    'Himachal Pradesh': 'HP', 'Jharkhand': 'JH', 'Karnataka': 'KA', 'Kerala': 'KL',
    'Madhya Pradesh': 'MP', 'Maharashtra': 'MH', 'Manipur': 'MN', 'Meghalaya': 'ML',
    'Mizoram': 'MZ', 'Nagaland': 'NL', 'Odisha': 'OD', 'Punjab': 'PB',
    'Rajasthan': 'RJ', 'Sikkim': 'SK', 'Tamil Nadu': 'TN', 'Telangana': 'TS',
    'Tripura': 'TR', 'Uttar Pradesh': 'UP', 'Uttarakhand': 'UK', 'West Bengal': 'WB',
    'Delhi (NCT)': 'DL', 'Jammu and Kashmir': 'JK', 'Ladakh': 'LA', 'Chandigarh': 'CH',
    'Puducherry': 'PY', 'Andaman and Nicobar Islands': 'AN',
    'Dadra and Nagar Haveli and Daman and Diu': 'DD', 'Lakshadweep': 'LD'
  };

  global.EcoIndiaLocations = {
    STATES: INDIA_STATES,
    CODES: STATE_CODES,
    getStateList: function () {
      return Object.keys(INDIA_STATES);
    },
    getDistricts: function (stateName) {
      return INDIA_STATES[stateName] || ['Central District', 'Rural District'];
    },
    getStateCode: function (stateName) {
      return STATE_CODES[stateName] || 'IND';
    }
  };

}(window));
