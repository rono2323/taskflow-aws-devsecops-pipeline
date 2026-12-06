
pipeline {
    agent any

    tools {
        nodejs 'NodeJS-22'
    }

    parameters {
        booleanParam(
            name: 'DEPLOY_TO_KUBERNETES',
            defaultValue: false,
            description: 'Deploy to Kubernetes after the EC2 deployment'
        )
    }

    environment {
        IMAGE_NAME = 'taskflow'
        DOCKERHUB_CREDENTIALS = 'dockerhub-creds'
        SONAR_CREDENTIALS = 'sonar-token'
        K8S_NAMESPACE = 'taskflow'
        K8S_DEPLOYMENT = 'taskflow-backend'
        K8S_CONTAINER = 'backend'
        EC2_APP_DIR = '/opt/taskflow'
        EC2_HEALTH_URL = 'http://127.0.0.1:5501/health'
    }

    stages {

        stage('Checkout') {
            steps {
                checkout scm
                echo 'Source code checked out successfully.'
            }
        }

        stage('Install Dependencies') {
            steps {
                dir('backend') {
                    sh 'npm ci'
                }
            }
        }

        stage('Run Unit Tests') {
            steps {
                dir('backend') {
                    sh 'npm test -- --coverage'
                }
            }
        }

        stage('SonarQube Analysis') {
            steps {
                withCredentials([
                    string(
                        credentialsId: "${SONAR_CREDENTIALS}",
                        variable: 'SONAR_TOKEN'
                    )
                ]) {
                    sh '''
                        docker run --rm \
                          -e SONAR_HOST_URL="https://sonarcloud.io" \
                          -e SONAR_TOKEN="$SONAR_TOKEN" \
                          -v "$WORKSPACE:/usr/src" \
                          -w /usr/src \
                          sonarsource/sonar-scanner-cli
                    '''
                }
            }
        }

        stage('Trivy Filesystem Scan') {
            steps {
                sh '''
                    trivy fs \
                      --scanners vuln,misconfig,secret \
                      --severity HIGH,CRITICAL \
                      --exit-code 1 \
                      .
                '''
            }
        }

        stage('Docker Image Build') {
            steps {
                sh '''
                    docker build \
                      -t ${IMAGE_NAME}:${BUILD_NUMBER} \
                      -f backend/Dockerfile .
                '''
            }
        }

        stage('Trivy Image Scan') {
            steps {
                sh '''
                    trivy image \
                      --severity HIGH,CRITICAL \
                      --exit-code 1 \
                      ${IMAGE_NAME}:${BUILD_NUMBER}
                '''
            }
        }

        stage('Push Image to Docker Hub') {
            steps {
                withCredentials([
                    usernamePassword(
                        credentialsId: "${DOCKERHUB_CREDENTIALS}",
                        usernameVariable: 'DOCKER_USER',
                        passwordVariable: 'DOCKER_PASS'
                    )
                ]) {
                    sh '''
                        set +x
                        trap 'docker logout >/dev/null 2>&1 || true' EXIT

                        echo "$DOCKER_PASS" | docker login \
                          -u "$DOCKER_USER" \
                          --password-stdin

                        docker tag ${IMAGE_NAME}:${BUILD_NUMBER} \
                          "$DOCKER_USER/${IMAGE_NAME}:${BUILD_NUMBER}"

                        docker push \
                          "$DOCKER_USER/${IMAGE_NAME}:${BUILD_NUMBER}"

                        docker tag ${IMAGE_NAME}:${BUILD_NUMBER} \
                          "$DOCKER_USER/${IMAGE_NAME}:latest"

                        docker push \
                          "$DOCKER_USER/${IMAGE_NAME}:latest"
                    '''
                }
            }
        }

        stage('Deploy to EC2') {
            steps {
                withCredentials([
                    usernamePassword(
                        credentialsId: "${DOCKERHUB_CREDENTIALS}",
                        usernameVariable: 'DOCKER_USER',
                        passwordVariable: 'DOCKER_PASS'
                    )
                ]) {
                    sh '''
                        set +x

                        sudo mkdir -p "$EC2_APP_DIR"

                        sudo cp docker-compose.prod.yml \
                          "$EC2_APP_DIR/docker-compose.prod.yml"

                        printf 'DOCKERHUB_USERNAME=%s\\nIMAGE_TAG=%s\\n' \
                          "$DOCKER_USER" "$BUILD_NUMBER" \
                          | sudo tee "$EC2_APP_DIR/.env" >/dev/null

                        echo "$DOCKER_PASS" | docker login \
                          -u "$DOCKER_USER" \
                          --password-stdin

                        cd "$EC2_APP_DIR"

                        docker compose -f docker-compose.prod.yml pull

                        docker compose -f docker-compose.prod.yml up -d

                        docker logout
                    '''
                }
            }
        }

        stage('EC2 Health Check') {
            steps {
                sh '''
                    echo "Checking TaskFlow application health..."

                    curl -f \
                      --retry 12 \
                      --retry-delay 5 \
                      --retry-connrefused \
                      "$EC2_HEALTH_URL"

                    echo "EC2 application health check passed."
                '''
            }
        }

        stage('Deploy to Kubernetes') {
            when {
                expression {
                    return params.DEPLOY_TO_KUBERNETES
                }
            }

            steps {
                sh '''
                    echo "Deploying TaskFlow to Kubernetes..."

                    kubectl apply -f k8s/01-backend-deployment.yaml
                    kubectl apply -f k8s/04-configmap.yaml
                    kubectl apply -f k8s/02-mongodb-statefulset.yaml
                    kubectl apply -f k8s/03-backend-service.yaml
                    kubectl apply -f k8s/06-ingress.yaml
                    kubectl apply -f k8s/07-backend-hpa.yaml
                    kubectl apply -f k8s/08-backend-pdb.yaml

                    echo "Waiting for MongoDB..."

                    kubectl rollout status statefulset/mongodb \
                      -n "$K8S_NAMESPACE" \
                      --timeout=300s

                    echo "Updating backend image..."

                    kubectl set image \
                      deployment/$K8S_DEPLOYMENT \
                      $K8S_CONTAINER=rono23/${IMAGE_NAME}:${BUILD_NUMBER} \
                      -n "$K8S_NAMESPACE"

                    echo "Waiting for backend rollout..."

                    kubectl rollout status \
                      deployment/$K8S_DEPLOYMENT \
                      -n "$K8S_NAMESPACE" \
                      --timeout=300s

                    echo "Kubernetes deployment completed."
                '''
            }
        }

        stage('Build Information') {
            steps {
                sh '''
                    echo "Build Number: $BUILD_NUMBER"
                    echo "Git Commit:"
                    git log -1 --oneline

                    echo "Docker Image:"
                    echo "rono23/taskflow:$BUILD_NUMBER"

                    echo "Deployment completed successfully."
                '''
            }
        }
    }

    post {
        success {
            echo 'SUCCESS: TaskFlow CI/CD pipeline completed!'
        }

        failure {
            echo 'FAILED: TaskFlow pipeline failed. Check Jenkins Console Output.'
        }

        always {
            echo 'TaskFlow pipeline execution finished.'
        }
    }
}
