import { useEffect, useState } from "react"
import Step1EventForm from "../../Components/Organizer/Step1EventForm";
import '../Organizer/styles/CreateEvents.css'
import Step2Session from "../../Components/Organizer/Step2Sessions";
import EditSessions from "../../Components/Organizer/EditSessions";
import Step3Pricing from "../../Components/Organizer/Step3Categories";
import { useParams } from "react-router-dom";

export default function CreateEvents({addSession, createEvent}) {

    const {id} = useParams();
    const isEditMode = Boolean(id);
    // "Edit event" shows the saved sessions; the add sessions page and creating an event keep the old form
    const editExisting = isEditMode && !addSession;
    const [step, setStep] = useState(addSession && !createEvent ? 2 : 1);
    const [eventId, setEventId] = useState(null)

    

    useEffect(()=>{
      if(createEvent){
        console.log("create event called");
      }
    }, [createEvent])
   


    return (
        <>
            <div className="ce-header">

  <div className="ce-steps">
    <span className={step === 1 ? "active" : ""} onClick={() => setStep(1)}>
      <h4>Step 1</h4>
      <p>Basic Information</p>
    </span>
    <span className={step === 2 ? "active" : ""} onClick={() => eventId && setStep(2)}>
      <h4>Step 2</h4>
      <p>Sessions and Venue</p>
    </span>
    <span className={step === 3 ? "active" : ""} onClick={() => eventId && setStep(3)}>
      <h4>Step 3</h4>
      <p>Category and Pricing</p>
    </span>
  </div>
</div>


      <div hidden={step !== 1}>
          <Step1EventForm setStep={setStep}
           id = {id ? id : null}
           createEvent={createEvent}
           setEventId={setEventId}
          />
      </div>


      <div hidden={step !== 2}>
         {editExisting ? (
           <EditSessions eventId={id} />
         ) : (
           <Step2Session setStep={setStep} 
            eventId={eventId}
            id = {id? id : null}
            createEvent={createEvent}
           />
         )}
      </div>


      <div hidden={step !== 3}>
        <Step3Pricing eventId={eventId} step={step} />
      </div>

      {/* <div hidden={step !== 4}>
        
      </div> */}

     

                

        </>
    )
}