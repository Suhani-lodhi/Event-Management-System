import { getYoutubeId } from "../../../../../Backend/utils/youtube";


export default function EventVideo({ videoUrl, title }) {

  const videoId = getYoutubeId(videoUrl);
  if (!videoId) return null;

  return (
    <>
      <h2 className="sectionTitle">Watch the video</h2>
      <div className="videoWrapper">
        <iframe
          src={`https://www.youtube.com/embed/${videoId}`}
          title={`${title} video`}
          allow="accelerometer; encrypted-media; picture-in-picture"
          referrerPolicy="strict-origin-when-cross-origin"
          allowFullScreen
          loading="lazy"
        />
      </div>
      {/* <a
        className="videoFallback"
        href={videoUrl}
        target="_blank"
        rel="noopener noreferrer"
      >
        Can't play it? Watch on YouTube
      </a> */}
    </>
  );
}