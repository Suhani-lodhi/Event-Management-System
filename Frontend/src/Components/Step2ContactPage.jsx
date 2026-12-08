import { useState } from 'react';
import { toast } from 'react-toastify';

export default function Step2ContactInfo({ data, onNext, onBack }) {
  const [values, setValues] = useState({
    phoneNumber: data.phoneNumber,
    displayName: data.displayName,
    companyName: data.companyName,
    alternatePhoneNumber: data.alternatePhoneNumber,
  });
  const [error, setError] = useState('');

  const handleChange = (e) => {
    setValues({ ...values, [e.target.name]: e.target.value });
  };

  const handleSubmit = (e) => {
    if (values.phoneNumber.trim() === '' || values.displayName.trim() === '' || values.companyName.trim() === '') {
      setError("Please enter valid values.");
      e.preventDefault();
      return;
    }
      console.log(values.phoneNumber)

    if (values.phoneNumber > 9999999999 || values.phoneNumber < 1000000000) {
      console.log(values.phoneNumber)
      setError("Phone number should be of 10 digits.");
      e.preventDefault();
      return;
    }
     if (values.alternatePhoneNumber > 9999999999 || values.alternatePhoneNumber < 1000000000) {
      console.log(values.alternatePhoneNumber)
      setError("Alternate Phone number should be of 10 digits.");
      e.preventDefault();
      return;
    }
    e.preventDefault();
    onNext(values);
  };

  return (
    <form onSubmit={handleSubmit} className="wizard-step">
      <h2>Contact & Organization Info</h2>

      <input
        required
        name="phoneNumber"
        placeholder="Phone number"
        value={values.phoneNumber}
        onChange={handleChange}
        // minLength='10'
        // maxLength='10'
        // type='text'
        // inputMode='numeric'
        // pattern="\d{10}"
        type='number'
      />
      <input
        name="alternatePhoneNumber"
        placeholder="Alternate phone number (optional)"
        value={values.alternatePhoneNumber}
        onChange={handleChange}
        // minLength='10'
        // maxLength='10'
        // type='text'
        // inputMode='numeric'
        // pattern="\d{10}"
        type='number'
      />
      <input
        required
        name="displayName"
        placeholder="Display name"
        value={values.displayName}
        onChange={handleChange}
      />
      <input
        required
        name="companyName"
        placeholder="Company name"
        value={values.companyName}
        onChange={handleChange}
      />

      {error && <p className="error">{error}</p>}


      <div className="wizard-actions">
        <button type="button" onClick={onBack}>Back</button>
        <button type="submit">Next</button>
      </div>
    </form>
  );
}