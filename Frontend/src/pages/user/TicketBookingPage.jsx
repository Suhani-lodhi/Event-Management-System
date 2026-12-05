import { useEffect, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import {
  getBookingSummary,
  createPaymentOrder,
  payForBooking,
  getMovieBookingSummary,
  payForMovieTickets,
  confirmMovieBooking,
} from "../../api/user";
import { toast } from "react-toastify";
import '../user/styles/TicketBookingPage.css';
import {FontAwesomeIcon} from '@fortawesome/react-fontawesome'
import { faInfo } from "@fortawesome/free-solid-svg-icons";
const PAYMENT_WINDOW_SECONDS = 0.5 * 60;

const formatTime = (total) => {
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const mm = String(m).padStart(2, "0");
  const ss = String(s).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
};

export default function TicketBookingPage() {
  const { id } = useParams();                 
  const sessionId = id;
  console.log(sessionId)
  const { state } = useLocation();
  const items = state?.items;
  const selectedSeats = state?.selectedSeats;                 
  const navigate = useNavigate();

  const [summary, setSummary] = useState(null);
  // const [secondsLeft, setSecondsLeft] = useState(PAYMENT_WINDOW_SECONDS);
  const [loading, setLoading] = useState(true);
  const [paying, setPaying] = useState(false);
  const [bookedId, setBookedId] = useState(null);   
  const [settings, setSettings] = useState(state?.settings)

  const hasItems = Array.isArray(items) && items.length > 0;
  const hasSeats = Array.isArray(selectedSeats) && selectedSeats.length > 0;



  const backToSelection = () =>
    hasItems ? navigate(`/home/event/tickets/${sessionId}`, { replace: true }): navigate(`/home/sessions/${sessionId}/seats`);


  useEffect(() => {

  if (!hasItems && !hasSeats) {
    hasItems ? navigate(`/home/event/tickets/${sessionId}`, { replace: true }): navigate(`/home/sessions/${sessionId}/seats`);
    
    return;
  }

    async function load() {
      try {
        const data = hasItems
        ? await getBookingSummary({ sessionId, items })
        : await getMovieBookingSummary({ sessionId, selectedSeats });

      setSummary(data);
        // setSecondsLeft(PAYMENT_WINDOW_SECONDS);   
      } catch (err) {
        toast.error(err.message);
        backToSelection();
      } finally {
        setLoading(false);
      }
    }
    load();
   
  }, [sessionId]);


  // useEffect(() => {
  //   if (!summary || bookedId) return;
  //   const timer = setInterval(() => setSecondsLeft((s) => Math.max(0, s - 1)), 1000);
  //   return () => clearInterval(timer);
  // }, [summary, bookedId]);


  // useEffect(() => {
  //   if (!summary || bookedId || paying || secondsLeft > 0) return;
  //   toast.error("Payment time expired. Please select your tickets again.");
  //   backToSelection();
  // }, [secondsLeft, summary, bookedId, paying]);



  useEffect(() => {
  if (!summary || bookedId) return;          

  const handler = (e) => {
    e.preventDefault();
    e.returnValue = "";                       
  };
  window.addEventListener("beforeunload", handler);
  return () => window.removeEventListener("beforeunload", handler);
}, [summary, bookedId]);


  
  
  // opens the Razorpay popup for an order the backend created.
  // `confirm` receives the three Razorpay values and tells the backend to verify and book.
  const openCheckout = (order, confirm) => {
    const rzp = new window.Razorpay({
      key: order.keyId,
      amount: order.amount,
      currency: order.currency,
      order_id: order.orderId,
      name: "Occasia",
      description: "Ticket booking",

      // runs only if the payment succeeded
      handler: async (response) => {

        console.log("response---->",response);
        try {
          const data = await confirm({
            razorpay_order_id: response.razorpay_order_id,
            razorpay_payment_id: response.razorpay_payment_id,
            razorpay_signature: response.razorpay_signature,
          });
          toast.success("Booking confirmed");
          setBookedId(data.bookingId);
        } catch (err) {
          toast.error(err.message);
          if (err.status === 409) backToSelection();
        } finally {
          setPaying(false);
        }
      },

      // user closed the popup without paying
      modal: { ondismiss: () => setPaying(false) },
    });

    // bank declined or payment failed
    rzp.on("payment.failed", (r) => {
      toast.error(r.error.description || "Payment failed");
      setPaying(false);
    });

    rzp.open();
  };

  const handlePay = async () => {
    if (paying) return;
    setPaying(true);
    try {
      if (hasItems) {
        // ticket categories: backend creates the order, then verifies after payment
        const order = await createPaymentOrder({ sessionId, items });
        openCheckout(order, (rp) =>
          payForBooking({ sessionId, items, ...rp }),
        );
      } else {
        // movie seats: backend holds the seats and creates the order,
        // then verifies the payment and books the seats
        const order = await payForMovieTickets({ sessionId, selectedSeats });
        openCheckout(order, (rp) =>
          confirmMovieBooking({ sessionId, selectedSeats, ...rp }),
        );
      }
    } catch (err) {
      toast.error(err.message);
      console.log("error occured",err);
      setPaying(false);   // no finally: the popup is async, its callbacks reset "paying"
      if (err.status === 409) backToSelection();
    }
  };

  function handleCancel(){
       backToSelection();
  }

  function infoMessage(){
    let message= "";
    if(settings?.booking?.cancellationAllowed){
      message+= "Cancellation is allowed for the following booking. "
    }
    else{
      message+= "Cancellation is not allowed for the following booking. "
    }
    if(state?.movie === true){
      message += `Partial Cancellation is not allowed. `
    }
    if(settings?.booking?.refundAllowed){
      message+= `If cancelled then you will get ${settings?.booking?.refundPercentage}% of the booking amount.`
    }
    else{
      message+= "Refund is not allowed for the following booking. "
    }

    return message;
  }

  if (loading) return <p>Loading Summary</p>;
  if (!summary) return null;

  
  if (bookedId) {
    return (
      <div className="booking-summary-page">
        <h1>Booking Confirmed</h1>
        <p>Booking #{bookedId}</p>
        <p>
          <span className="status-badge status-confirmed">CONFIRMED</span>
        </p>
        <div className="summary-total">
          <p>Total tickets: {summary.totalCount}</p>
          <h2>Paid: ₹{summary.totalAmount.toLocaleString("en-IN")}</h2>
        </div>
        <button onClick={() => navigate("/home")}>Back to home</button>
      </div>
    );
  }

  return (
    <>
   
    <div className="booking-summary-page">
      
      <h1>Booking Summary</h1>

      {/* <p className={`hold-timer ${secondsLeft <= 120 ? "urgent" : ""}`}>
        Complete payment within {formatTime(secondsLeft)}
      </p> */}

      <div className="summary-items">
        {summary.items.map((item) => (
          <div key={item.sessionCategoryPriceId} className="summary-row">
            <div>
              <h3>{item.alias}</h3>
              <p>
                ₹{item.unitPrice.toLocaleString("en-IN")} × {item.quantity}
              </p>
            </div>
            <p>₹{item.subtotal.toLocaleString("en-IN")}</p>
          </div>
        ))}
      </div>

      <div className="summary-total">
        <p>Total tickets: {summary.totalCount}</p>
        <h2>Total: ₹{summary.totalAmount.toLocaleString("en-IN")}</h2>
      </div>

      <div style={{
        display: "flex",
        gap: "5px",
        padding: "15px",
        fontStyle: "italic",
        color: "grey",
        fontSize: "15px"
      }}>
        <FontAwesomeIcon icon={faInfo} className="info-icon" />
        <span>
            {infoMessage()}
        </span>
      </div>

      <div>
        {/* <button disabled={paying || secondsLeft === 0} onClick={handlePay}>
        {paying ? "Processing..." : "Pay now"}
      </button> */}
      <button disabled={paying} onClick={handlePay}>
        {paying ? "Processing..." : "Pay now"}
      </button>
      <button onClick={handleCancel}>Cancel</button>
      </div>
    </div>
    </>
  );
}