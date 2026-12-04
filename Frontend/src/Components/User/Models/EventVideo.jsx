

export default function EventVideo({ videoUrl, title }) {

  if (!videoUrl) return null;

  return (
    <>
      <h2 className="sectionTitle">Watch the video</h2>
      <div className="videoWrapper">
        <iframe
          src={videoUrl}
          title={`${title} video`}
          allow="accelerometer; encrypted-media; picture-in-picture"
          allowFullScreen
          loading="lazy"
        />
      </div>
      <a
        className="videoFallback"
        href={videoUrl}
        target="_blank"
        rel="noopener noreferrer"
      >
        Can't play it? Watch on YouTube
      </a>
    </>
  );
}