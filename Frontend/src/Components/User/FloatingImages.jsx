import { Swiper, SwiperSlide } from 'swiper/react';
import { Autoplay } from 'swiper/modules';

import 'swiper/css';
import './Styles/FloatingImage.css';

import img1 from './images/national-asian-culture-center-57oPg_ksI4k-unsplash.jpg';
import img2 from './images/krists-luhaers-AtPWnYNDJnM-unsplash.jpg';
import img3 from './images/mitchell-orr-bYYtehpPaeE-unsplash.jpg';


const images = [img1, img2, img3];

const slides = [...images, ...images];

export default function FloatingImage() {
  return (
    <div className="floating-wrapper">
      <Swiper
        modules={[Autoplay]}
        slidesPerView={3}
        spaceBetween={24}
        loop={true}
        speed={8000}                     
        autoplay={{
          delay: 0,                       
          disableOnInteraction: false,
          pauseOnMouseEnter: false,
        }}
        allowTouchMove={false}            
        breakpoints={{
          0:    { slidesPerView: 1.5 },
          600:  { slidesPerView: 2.5 },
          1024: { slidesPerView: 3.5 },
        }}
        className="floating-swiper"
      >
        {slides.map((src, i) => (
          <SwiperSlide key={i}>
            <img src={src} alt={`slide-${i}`} className="floating-img" />
          </SwiperSlide>
        ))}
      </Swiper>
    </div>
  );
}