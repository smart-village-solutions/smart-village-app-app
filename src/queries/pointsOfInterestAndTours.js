import gql from 'graphql-tag';

const pointsOfInterestAndToursQuery = (withCategoryFilters) => gql`
  query PointsOfInterestAndTours(
    $idsTour: [ID]
    $idsPoi: [ID]
    $categoryIdsPoi: [ID]
    ${withCategoryFilters ? '$includePoiCategoryIds: [ID] $excludePoiCategoryIds: [ID]' : ''}
    $limit: Int
    $orderPoi: PointsOfInterestOrder
    $orderTour: ToursOrder
    $onlyWithImage: Boolean
  ) {
    pointsOfInterest(
      ids: $idsPoi
      categoryIds: $categoryIdsPoi
      ${
        withCategoryFilters
          ? 'includeDisplayedCategoryIds: $includePoiCategoryIds excludeDisplayedCategoryIds: $excludePoiCategoryIds'
          : ''
      }
      limit: $limit
      order: $orderPoi
      onlyWithImage: $onlyWithImage
    ) {
      id
      name
      category {
        id
        name
      }
      description
      mediaContents {
        id
        contentType
        captionText
        copyright
        sourceUrl {
          id
          url
        }
      }
      addresses {
        id
        city
        street
        zip
        kind
      }
      contact {
        id
        firstName
        lastName
        phone
        email
        fax
        webUrls {
          id
          url
          description
        }
      }
      webUrls {
        id
        url
        description
      }
    }

    tours(ids: $idsTour, limit: $limit, order: $orderTour, onlyWithImage: $onlyWithImage) {
      id
      name
      category {
        id
        name
      }
      description
      mediaContents {
        id
        contentType
        captionText
        copyright
        sourceUrl {
          id
          url
        }
      }
      addresses {
        id
        city
        street
        zip
        kind
      }
      contact {
        id
        firstName
        lastName
        phone
        email
        fax
        webUrls {
          id
          url
          description
        }
      }
      webUrls {
        id
        url
        description
      }
      dataProvider {
        id
        logo {
          id
          url
        }
        name
      }
    }
  }
`;

export const GET_POINTS_OF_INTEREST_AND_TOURS = pointsOfInterestAndToursQuery(false);
export const GET_FILTERED_POINTS_OF_INTEREST_AND_TOURS = pointsOfInterestAndToursQuery(true);
