import Link from "next/link";
export default function Credits() {
  return (
    <main className="credits">
      <h1>Map and photo credits</h1>
      <h2>District geography</h2>
      <p>
        District polygons are derived from geoBoundaries gbOpen India ADM2,
        sourced from Pathways Data Pvt. Ltd. and the Government of India Local
        Government Directory. The map uses the 20 Jammu and Kashmir districts
        with normalized district names.{" "}
        <a href="https://www.geoboundaries.org/api/current/gbOpen/IND/ADM2/">
          Source and metadata
        </a>{" "}
        · <a href="https://opendatacommons.org/licenses/odbl/1-0/">ODbL 1.0</a>{" "}
        ·{" "}
        <a href="/map/districts.json" download>
          Download the district data
        </a>
      </p>
      <p>
        The terrain raster is shaded from Mapzen Terrarium elevation tiles.{" "}
        <a href="https://registry.opendata.aws/terrain-tiles/">
          Terrain Tiles on AWS
        </a>{" "}
        ·{" "}
        <a href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md">
          Elevation sources and attribution
        </a>
      </p>
      <h2>Base maps</h2>
      <p>
        Street map tiles ©{" "}
        <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>{" "}
        (ODbL). Satellite imagery and labels © Esri, Maxar, Earthstar Geographics and the GIS
        user community. Terrain tiles ©{" "}
        <a href="https://opentopomap.org/about">OpenTopoMap</a> (CC-BY-SA). Maps are drawn with{" "}
        <a href="https://leafletjs.com">Leaflet</a>.
      </p>
      <h2>Dal Lake photograph</h2>
      <p>
        “Sunset at Dal Lake, Srinagar” by Pradeepkjoshi, displayed with a
        responsive crop.{" "}
        <a href="https://commons.wikimedia.org/wiki/File:Sunset_at_Dal_Lake,_Srinagar.jpg">
          Original photograph
        </a>{" "}
        ·{" "}
        <a href="https://creativecommons.org/licenses/by-sa/4.0/">
          CC BY-SA 4.0
        </a>
      </p>
      <h2>Official observations</h2>
      <p>
        Weather bulletins are supplied by{" "}
        <a href="https://sachet.ndma.gov.in/CapFeed">NDMA SACHET</a>. Recorded
        seismic events come from the{" "}
        <a href="https://earthquake.usgs.gov/fdsnws/event/1/">
          USGS Earthquake Catalog
        </a>
        .
      </p>
      <Link className="red-action" href="/">
        Return to RESQNET
      </Link>
    </main>
  );
}
