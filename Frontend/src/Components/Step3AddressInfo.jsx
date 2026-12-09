import { useState } from 'react';
import { toast } from 'react-toastify';

export default function Step3AddressInfo({ data, onNext, onBack }) {
  const [values, setValues] = useState({
    addressLine1: data.addressLine1,
    city: data.city,
    state: data.state,
    country: data.country,
    pincode: data.pincode,
  });
    const [error, setError] = useState('');


  const handleChange = (e) => {
    setValues({ ...values, [e.target.name]: e.target.value });
  };

  const handleSubmit = (e) => {
    if (values.addressLine1.trim() === '' ||
      values.city.trim() === '' ||
      values.state.trim() === '' ||
      values.country.trim() === '' ||
      values.pincode.trim() === '') {
        setError("Please enter valid values.")
       e.preventDefault();
      return;
    }

    if(values.pincode>999999 || values.pincode<100000){
setError("Pincode should be of length 6.")
       e.preventDefault();
      return;
    }
    e.preventDefault();
    onNext(values);
  };

  return (
    <form onSubmit={handleSubmit} className="wizard-step">
      <h2>Address Info</h2>

      <input
        required
        name="addressLine1"
        placeholder="Address line 1"
        value={values.addressLine1}
        onChange={handleChange}
      />
      <input
        required
        name="city"
        placeholder="City"
        value={values.city}
        onChange={handleChange}
      />
      <input
        required
        name="state"
        placeholder="State"
        value={values.state}
        onChange={handleChange}
      />
      <input
        required
        name="country"
        placeholder="Country"
        value={values.country}
        onChange={handleChange}
      />
      <input
        required
        name="pincode"
        placeholder="Pincode"
        value={values.pincode}
        onChange={handleChange}
        // minLength='6'
        // maxLength='6'
        // type='text'
        // inputMode='numeric'
        // pattern="\d{6}"
        type='number'
      />

            {error && <p className="error">{error}</p>}


      <div className="wizard-actions">
        <button type="button" onClick={onBack}>Back</button>
        <button type="submit">Next</button>
      </div>
    </form>
  );
}